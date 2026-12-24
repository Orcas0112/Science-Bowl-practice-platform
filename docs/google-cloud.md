# Publish on Google Cloud Run

One container holds the website, the API and the moderator voice. Profiles, matches and rooms live in a Postgres database.
The tables are created automatically the first time the server starts.

## 1. Database

Create a Postgres database and copy its connection string (`postgresql://user:password@host/name?sslmode=require`).
[Neon](https://neon.com) has a free plan. Treat the string like a password: never put it in the repository or a chat.

## 2. Google Cloud project

1. Open <https://console.cloud.google.com>, create a project and turn on billing.
2. In **Billing > Budgets & alerts**, add a small budget. It sends an email; it does not stop spending.

## 3. Service

The `Dockerfile` must already be on the `main` branch, so merge this setup first.

In **Cloud Run**, create a service that deploys continuously from a repository. Connect GitHub, pick this repository and the
`main` branch, and choose the `Dockerfile` build with the source location `/Dockerfile`. Then set:

| Setting | Value | Why |
|---|---|---|
| Authentication | Allow public access | Friends have no Google role in your project |
| Billing | Instance-based | The voice is prepared between requests |
| Minimum / maximum instances | 0 / 1 | Stops when idle; the voice files and the cost stay on one server |
| Maximum concurrent requests per instance | 1000 | Every open room holds one request; the default of 80 would lock everyone else out |
| Memory / CPU | 4 GiB / 2 | Starting estimate for the voice model; adjust from the Metrics tab |
| Container port | 8080 | |
| Request timeout | 3600 seconds | Live rooms keep a connection open |
| Startup CPU boost | On | Shorter first load |
| Secret, exposed as environment variable `DATABASE_URL` | The connection string | |

If Google offers to grant the service account access to the secret, accept. Otherwise give the service's own service account the
**Secret Manager Secret Accessor** role on that secret; without it the service cannot start.

Do not set `PORT` yourself. Later pushes to `main` deploy automatically.

## 4. Check it

1. Open `https://<your-service>.run.app`; the nickname page should appear.
2. Create a nickname and start a Quick round. Confirm that you hear the moderator.
3. Create a Multiplayer room and send the invite link to a friend.

If the service does not start, open its **Logs**. A message about secret access means the role in step 3 is missing. "Could not prepare the database" means `DATABASE_URL` is wrong or unreachable.

## Good to know

- The first visit after a quiet period is slow, because the server and the voice model have to start.
- Anyone with the link can play. There are no accounts: a profile belongs to the browser that created it.
- Rendered speech is kept in the server's memory and disappears when it stops.
