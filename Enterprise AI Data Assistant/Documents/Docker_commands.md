# Run your application

1. First validate the Compose configuration:
```
docker compose config
```
This checks YAML structure, variable interpolation, and Compose configuration.

2. Build the containers:
```
docker compose build
```

3. Start the application
```
docker compose up -d
```

4. Check container status
```
docker compose ps
```

Wait for:
- PostgreSQL: healthy
- Ollama: healthy
- Model-init: exited with code 0
- Backend: healthy
- Frontend: healthy
- Main NGINX: healthy

5. View logs:
```
docker compose logs -f
```

Or inspect individual services:
```
docker compose logs -f backend
docker compose logs -f ollama
docker compose logs -f nginx
```

6. Test the application
Angular application
```
Browser

http://localhost/
```

Backend health
```
API

http://localhost/api/health
```

## Expected startup sequence
1. PostgreSQL starts and becomes healthy.
2. Ollama starts and becomes healthy.
3. Model-init downloads Phi-3.
4. Node.js backend starts and becomes healthy.
5. Angular frontend becomes healthy.
6. NGINX starts and accepts browser traffic.

Your application should then be accessible at:
```
http://localhost
```

---

This command is executed in your **Windows terminal (PowerShell)** or inside the PostgreSQL container. It creates a backup of your PostgreSQL database.

For your Docker Compose project, I recommend running it inside the PostgreSQL container.

## **1. Where does the backup get created?**

If you execute:

```
docker compose exec postgres pg_dump \
  -U postgres \
  -d text_to_sql_demo \
  -F c \
  -f /tmp/banking_backup.dump
```

The backup will be created inside the PostgreSQL container:

```
/tmp/banking_backup.dump
```

It will NOT automatically appear in your Windows project folder.

## **2. Copy the backup to your Windows project**

Run:

```
docker compose cp postgres:/tmp/banking_backup.dump ./backups/banking_backup.dump
```

Your project structure will look like:

**Enterprise AI Data Assistant/**

&#x20;database/

&#x20;backend/

&#x20;frontend/

&#x20;nginx/

&#x20;**backups/**

&#x20;banking_backup.dump

&#x20;docker-compose.yml

&#x20;.env

**Create the folder first:**

```
New-Item -ItemType Directory -Force backups
```

## **3. Complete commands**

Run these from your project root in PowerShell:

```
# Create backup directory
New-Item -ItemType Directory -Force backups

# Generate database backup
docker compose exec postgres pg_dump -U postgres -d text_to_sql_demo -F c -f /tmp/banking_backup.dump

# Copy backup to Windows
docker compose cp postgres:/tmp/banking_backup.dump ./backups/banking_backup.dump
```

## **4. How to restore the backup?**

```
docker compose cp ./backups/banking_backup.dump postgres:/tmp/banking_backup.dump

docker compose exec postgres pg_restore -U postgres -d text_to_sql_demo --clean --if-exists /tmp/banking_backup.dump
```

Important
> &#x20;Restore with `--clean` can replace existing database objects. Take another backup before restoring.


**My recommendation:** Keep `backups/` outside your Git repository and periodically copy database backups to a separate drive. Your Docker volume protects against container recreation, but not accidental volume deletion or disk failure.