const API_BASE = 'http://localhost:3000'
const noteForm = document.getElementById('noteForm')
const noteBody = document.getElementById('noteBody')
const emptyMessage = document.getElementById('emptyMessage')
const notesGrid = document.getElementById('notesGrid')


async function getNotes() {
    const response = await fetch(`${API_BASE}/api/notes`)
    const data = await response.json()
    showNotes(data.notes)
}

function showNotes(notes) {
    notesGrid.innerHTML = ''
    if (notes.length === 0) {
        emptyMessage.style.display = 'block'
        return
    }
    emptyMessage.style.display = 'none'
    for (let i = 0; i < notes.length; i++) {
        let note = notes[i]
        notesGrid.innerHTML += `
            <div class="noteBox">
                <p>${note.body}</p>
                <button onclick="deleteNote(${note.id})">Delete</button>
            </div>`
    }
}

if (noteForm) {
    noteForm.addEventListener('submit', async (event) => {
        event.preventDefault()
        const text = noteBody.value
        await fetch(`${API_BASE}/api/v1/notes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ body: text })
        })
        noteBody.value = ''
        getNotes()
    })
}

async function deleteNote(id) {
    await fetch(`${API_BASE}/api/notes/${id}`, {
        method: 'DELETE'
    })
    getNotes()
}

if (noteForm) {
    getNotes()
}

const accountLoginForm = document.getElementById('accountLoginForm')
const accountEmail = document.getElementById('accountEmail')
const accountPassword = document.getElementById('accountPassword')
const loginError = document.getElementById('loginError')

async function sendLoginForm(event) {
    event.preventDefault()
    const enteredEmail = accountEmail.value.trim()
    const enteredPassword = accountPassword.value

    if (enteredEmail === '' || enteredPassword === '') {
        loginError.textContent = 'Username and/or password is incorrect.'
        return
    }

    const response = await fetch(`${API_BASE}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            email: enteredEmail,
            password: enteredPassword
        })
    })

    const serverReply = await response.json()

    if (!response.ok) {
        loginError.textContent = 'Username and/or password is incorrect.'
        return
    }

    loginError.textContent = 'Username and/or password is incorrect.'
    accountPassword.value = ''
}

if (accountLoginForm) {
    accountLoginForm.addEventListener('submit', sendLoginForm)
}