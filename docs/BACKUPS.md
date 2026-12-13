# Database backups

The free Atlas plan (M0) has no automatic backups, so a GitHub workflow makes them.

## What happens

- Every night at 02:30 Bangladesh time, the workflow **Database backup (daily)** copies the whole
  `communityhub` database (every community, every record, the change history included).
- The copy is locked with your password (`BACKUP_PASSPHRASE`, AES-256). The repository is public, so
  an unlocked copy is never uploaded.
- Each run then proves the copy works: it unlocks it, restores it into a throw-away database
  (`communityhub_backupcheck`), checks the record counts match, and deletes the throw-away database.
  The real database is only read.
- The locked file is kept for **90 days** on that run's page (Actions → Database backup → a run →
  Artifacts). Older ones are deleted by GitHub automatically.
- Cost: nothing. A run takes about 2 minutes of the free Actions minutes.

The Excel download in Settings is a second, human-readable copy. Download it now and then and keep it
somewhere safe too.

## One-time setup (you)

1. Make up a long password (at least 16 characters; 4 or 5 random words works well). Write it down
   or keep it in a password manager. **If it is lost, the backups can't be opened by anyone.**
2. GitHub → the repository → Settings → Secrets and variables → Actions → New repository secret.
   Name: `BACKUP_PASSPHRASE`, value: the password. Never paste it into chat.
3. Actions → Database backup (daily) → Run workflow, to make the first backup now.

## Restoring (only if something goes wrong)

Ask the developer first; restoring replaces data. The steps, on any computer with the free
[MongoDB Database Tools](https://www.mongodb.com/try/download/database-tools) and `openssl`:

```sh
# 1. Download the artifact zip from the run's page and unzip it.
# 2. Unlock it (asks for the password):
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in communityhub-DATE.archive.gz.enc -out backup.archive.gz
# 3a. Safest: restore into a NEW database to look at it first:
mongorestore --uri "<connection string>" --archive=backup.archive.gz --gzip --nsFrom='communityhub.*' --nsTo='communityhub_restored.*'
# 3b. Replace the live data (only when you are sure):
mongorestore --uri "<connection string>" --archive=backup.archive.gz --gzip --drop
```

## Good to know

- GitHub pauses scheduled workflows after 60 days with no commits to the repository. If that
  happens, GitHub sends an email; open Actions and press "Enable workflow".
- GitHub can start scheduled runs late on busy days. Daily runs still happen; the 10-minute
  keep-awake ping is the one that suffers from this.
