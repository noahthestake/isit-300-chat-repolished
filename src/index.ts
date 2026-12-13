import { mkdirSync } from 'node:fs'
import { Database } from 'bun:sqlite'
import bcrypt from 'bcryptjs'
import { Hono } from 'hono'
import { serveStatic } from 'hono/bun'
import { cors } from 'hono/cors'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { randomUUID } from 'node:crypto'
import type { Context } from 'hono'

type Note = {
  id: number
  body: string
  created_at: string
}


mkdirSync('data', { recursive: true })

const app = new Hono()
app.use('*', cors({
  origin: 'http://localhost:8080',
  credentials: true,
}))
const db = new Database('data/app.db')
const SESSION_COOKIE = 'session_id'

db.exec(`
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`)

db.run(`
  CREATE TABLE IF NOT EXISTS chats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL DEFAULT 'New chat',
    messages TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);



app.get('/api/v1/health', (c) => c.json({ ok: true }))
app.get('/hello', (c) => c.json({message:'hey there!'}))

app.get('/login', async (c) => {
  const loginHtml = await Bun.file('frontend/login.html').text()
  return c.html(loginHtml)
})
app.post('/api/login', async (c) => {
  //accept email and password
  //hash password
  //check if user exists
  //if user exists, check if password is correct
  //if password is correct, return user
  //if passowrd is incorrect, return error
  //if user does not exist, return error
  //return user

  const body = (await c.req.json().catch(() => ({}))) as {
    email?: string
    password?: string
  }

  const email = (body.email ?? '').trim().toLowerCase()
  const password = body.password ?? ''

  if (!email || !password) {
    return c.json({ received: false, status: 'Email and password are required' }, 400)
  }

  const user = db.query('SELECT id, email, password_hash FROM users WHERE email = ?').get(email) as { id: number; email: string; password_hash: string } | undefined
  if (!user) {
    return c.json({ error: 'Invalid credentials' }, 401)
  }

  const matches = await bcrypt.compare(password, user.password_hash)
  if (!matches) {
    return c.json({ error: 'Invalid credentials' }, 401)
  }

  const sessionId = randomUUID()
  db.query('INSERT INTO sessions (id, user_id) VALUES (?, ?)').run(sessionId, user.id)
  setCookie(c, SESSION_COOKIE, sessionId, { httpOnly: true, sameSite: 'Lax', path: '/' })

  return c.json({ ok: true, email: user.email })
})

app.get('/register', async (c) => {
  const registerHtml = await Bun.file('frontend/register.html').text()
  return c.html(registerHtml)
})

app.post('/api/register', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    email?: string
    password?: string
  }
  
  const email = (body.email ?? '').trim().toLowerCase()
  const password = body.password ?? ''

  if (!email || !password) {
    return c.json({ error: 'Email and password fields are required' }, 400)
  }

  if(password.length < 8) {
    return c.json({error: 'Password must be at least 8 characters long'}, 400)
    }

  const existing = db.query('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined
  if(existing) {
    return c.json({error: 'email already in use'}, 409)
  }

  const passwordHash = await bcrypt.hash(password, 10)
  const result = db.query('INSERT INTO users (email, password_hash) VALUES (?,?)').run(email, passwordHash)
  return c.json({ ok: true, id: Number(result.lastInsertRowid), email}, 201)

})

function getSessionUser(c: Context): { id: number; email: string } | null {
  const sessionId = getCookie(c, SESSION_COOKIE)
  if (!sessionId) {
    return null
  }
  const row = db
    .query(
      `SELECT users.id AS id, users.email AS email
       FROM sessions
       JOIN users ON users.id = sessions.user_id
       WHERE sessions.id = ?`,
    )
    .get(sessionId) as { id: number; email: string } | undefined
  return row ?? null
}

function requireAuth(c: Context): { id: number; email: string } | Response {
  const user = getSessionUser(c)
  if (!user) {
    return c.json(
      {
        error: 'unauthenticated',
        message:'Sign in required. Open /login.html, then retry with credentials included.',
      },
      401,
    )
  }
  return user
}

app.get('/api/me', (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) {
    return auth
  }
  return c.json({ok: true, email:auth.email, id: auth.id, CAN_EDIT: true, CAN_VIEW: true, CAN_DELETE: false})
})

app.post('/api/logout', (c) => {
  const sessionId = getCookie(c, SESSION_COOKIE)
  if (sessionId) {
    db.query('DELETE FROM sessions where id = ?').run(sessionId)
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
  return c.json({ ok: true })
})  


//   const user = db.query('SELECT id, email, password_hash FROM users WHERE email = ?').get(email) as { id: number; email: string; password_hash: string } | undefined
//   if (!user) {
//     return c.json({ error: 'User not found' }, 404)
//   }

//   if (await bcrypt.compareSync(password, user.password_hash)) {
//     return c.json({ error: 'Incorrect password' }, 401)
//   }

  // return c.json({ ok: true, user: { id: user.id, email: user.email } })

// app.post('/api/register', async (c) => {}) 

app.get('/api/notes', (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) {
    return auth
  }
  const rows = db.query('SELECT id, body, created_at FROM notes ORDER BY id DESC').all() as Note[]
  return c.json({ notes: rows, user: { email: auth.email }})
})


app.post('/api/notes', async (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) {
    return auth
  }
  const body = await c.req.json<{ body?: string }>()
  if (!body.body || body.body.trim().length === 0) {
    return c.json({ error: 'Note body is required' }, 400)
  }
  const result = db.query('INSERT INTO notes (body) VALUES (?)').run(body.body.trim())
  return c.json({ id: Number(result.lastInsertRowid) }, 201)
})

const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://ollama:11434"
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? 'gemma3:270m'

app.get("/api/ollama-status", async (c) => {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`)
    if (!response.ok) {
      return c.json({ ok: false, error: `Ollama returned ${response.status}` }, 503)
    }
    const payload = (await response.json()) as { models?: Array<{ name?: string }> }
    const models = (payload.models ?? [])
      .map((model) => model.name ?? "")
      .filter((name) => name.length > 0)
    return c.json({ ok: true, ollamaUrl: OLLAMA_URL, models })
  } catch (error) {
    return c.json({ ok: false, error: String(error) }, 503)
  }
})
 
app.delete('/api/notes/:id', (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) {
    return auth
  }
  const id = c.req.param('id')
  db.query('DELETE FROM notes WHERE id = ?').run(id)
  return c.json({ success: true })
})

app.post('/api/chat', async (c)=> {
  const auth = requireAuth(c)
  if (auth instanceof Response) {
    return auth
  }
  const body = (await c.req.json()) as { chatId?: number; userMessage?: string }
  const chatId = body.chatId;
  const userMessage = body.userMessage;

  const chat = db.query("SELECT messages FROM chats WHERE id = ?").get(chatId) as any;
  if (!chat) {
    return c.json({ error: 'Chat not found' }, 404);
  }

  const messages = JSON.parse(chat.messages);
  messages.push({ role: 'user', content: userMessage });


  const response = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: 'POST', 
    headers: { 'Content-Type': 'application/json'},
    body: JSON.stringify({ model: OLLAMA_MODEL, messages: messages, stream: false }),
  })

if (!response.ok) {
    return c.json({ error: `Ollama returned ${response.status}` }, 502)
  }
  const payload = (await response.json()) as { message?: { content?: string }; error?: string }
  if (payload.error) {
    return c.json({ error: payload.error }, 502)
  }
  const reply = payload.message?.content?.trim()
  if (!reply) {
    return c.json({ error: 'Empty reply from Ollama' }, 502)
  }
  messages.push({ role: 'assistant', content: reply });
  db.query("UPDATE chats SET messages = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(JSON.stringify(messages), chatId);
  return c.json({ reply, source: 'ollama', model: OLLAMA_MODEL })  

})

app.get('/api/chats', (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) {
    return auth
  }
  const chats = db.query("SELECT id, title, updated_at FROM chats ORDER BY updated_at DESC, id DESC").all();
  return c.json({ chats, user: { email: auth.email } });
});

app.post('/api/chats', (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) {
    return auth
  }
  const result = db.query("INSERT INTO chats (title, messages) VALUES ('New chat', '[]') RETURNING id").get() as any;
  return c.json({ id: result.id });
});

app.get('/api/chats/:id', (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) {
    return auth
  }
  const id = c.req.param('id');
  const chat = db.query("SELECT * FROM chats WHERE id = ?").get(id) as any;

  if (!chat) {
    return c.json({ error: 'Chat not found' }, 404);
  }

  chat.messages = JSON.parse(chat.messages);
  return c.json(chat);
});

app.delete('/api/chats/:id', (c) => {
  const auth = requireAuth(c)
  if (auth instanceof Response) {
    return auth
  }
  const chatId = c.req.param('id');
  db.query('DELETE FROM chats WHERE id = ?').run(chatId);
  return c.json({ success: true });
});



app.use('/*', serveStatic({ root: './public' }))
app.use('/*', serveStatic({ root: './frontend' }))

export default {
  port: 3000,
  hostname: '0.0.0.0',
  fetch: app.fetch,
}
