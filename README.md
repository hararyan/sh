# devops-scripts (Vercel)

Dark "hacker" site. Click **+ add script**, give a title, paste the code, save.
The one-line install command is generated for you from the title.

```
Install Node  ->  curl -fsSL https://YOUR-SITE.vercel.app/install-node.sh | sudo bash
```

## Project layout

```
public/index.html   the website
api/scripts.js      list / create / edit / delete scripts
api/raw.js          serves /<name>.sh and /get.sh as plain text for curl
api/_lib.js         shared helpers (storage, auth)
seed/               jenkins, docker, nginx + get.sh, loaded on first visit
vercel.json         rewrites /<name>.sh -> api/raw
```

## Deploy on Vercel (about 5 minutes)

1. Push this folder to a GitHub repo.
2. Vercel -> **Add New Project** -> import the repo. Framework preset: **Other**. Deploy.
3. In the project: **Storage** tab -> **Create / Connect Database** -> choose **Upstash Redis**
   (free plan). Connect it to the project. This adds the `KV_REST_API_URL` and
   `KV_REST_API_TOKEN` environment variables automatically.
4. **Settings -> Environment Variables** -> add `ADMIN_PASSWORD` (a long random password).
5. **Redeploy** (Deployments -> ... -> Redeploy) so the new variables take effect.

Open your `.vercel.app` URL. The three starter scripts appear on first load.

> Why Redis? Vercel functions have no permanent disk, so scripts can't be saved in files.
> Scripts are stored in the Redis database instead.

## Using it

- **+ add script**: title (becomes `<title>.sh`), description, paste script, admin password, save.
  After saving you get the ready-to-copy VM command and a "User data" snippet.
- **edit / del** on each card (admin password required). Viewing and copying needs no password.
- **multi-install**: tick several tools and copy ONE command:
  `curl -fsSL https://YOUR-SITE/get.sh | sudo bash -s jenkins docker nginx`

Commands always use the domain you open the site on, so a custom domain just works.

## On a new VM

```bash
curl -fsSL https://YOUR-SITE.vercel.app/jenkins.sh | sudo bash
```

Or paste it in the cloud **User data** box when creating the VM and type nothing.

## Security

- Scripts run as root on your VMs: use a long `ADMIN_PASSWORD` and keep it private.
- 10 wrong passwords from one IP blocks it for 10 minutes.
- Vercel gives you HTTPS automatically.
- Reserved titles: `get`, `api`, `index`.
- Free-tier limits apply (Upstash and Vercel); fine for personal use.
