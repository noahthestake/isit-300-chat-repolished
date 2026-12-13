This project is a multifunctional web application containing a notes page and a chat application that connects an HTML frontend to an Ollama AI model (Gemma3) for a chatbot experience with Nginx. The backend is run by Bun/Hono saving users, sessions, notes, and chat histories to SQLite using Docker containers. 

Docker, Docker Compose, and mkcert (shown later) are prerequisites to use this app. Make sure that ports 8080, 3000, 80, and 443 are available. Make sure to download Docker and Docker Compose before continuing.

Download the files. Before running the program, local HTTPS certificates must be generated for the Caddy server. Delete the existing PEM files in the certs directory, and create new certs by running this command in the terminal of the project:

```
mkcert -cert-file certs/week8.test.pem -key-file certs/week8.test-key.pem week8.test
```

Force Caddy to rebuild by running:

```
docker compose up -d --force-recreate --no-deps caddy
```

Run the following compose in the terminal once the above steps are complete: 

```
docker compose -f compose.yml -f compose.ollama.yml up --build
```

Once the containers are up, you must register and log in before using the Notes or Chat page. Visiting either page while signed out displays a message prompting you to log in or register.

To register, go to:
http://localhost:8080/register.html

Passwords must be at least 8 characters long and are hashed with bcryptjs before being stored in SQLite. There is no password reset feature available, so remember the email/password used.

After registering, log in at:
http://localhost:8080/login.html

Logging in verifies your password hash, creates a session in SQLite, sets an httpOnly session_id cookie, and redirects you to the Notes page. 

After logging in, you can go to the Notes page at:
http://localhost:8080/index.html

Type your note in the box and then click "Add note" to display it below with its date and time.

Click "Delete" on any note to remove it.

To access the chatbot with saved chat history after logging in, go to:

http://localhost:8080/chat.html

When you type a chat in the text box and click send, the browser will send the request to the Bun app, which will ask Ollama for an AI response and return it to the browser. There is a visual with the draw.io file provided in the repository for reference.

If you want to create a new chat thread, you can click the "New Chat" button on the top left to start a new chat with an incrementing chat id in SQLite. You can also delete chats using the delete button. You can go back to old chats that you have not deleted yet and it will resume that chat's history. Further development will be implemented to change the name of chats and the proper chat id numbers.

Click "Log out" in the top bar on either page to delete your session from SQLite, clear the session cookie, and return to the login page.  

To shut down the container, run this in the terminal after pressing 'd' to detach:

```
docker compose -f compose.yml -f compose.ollama.yml down
```

Refer to the video provided in the files for demonstration.

