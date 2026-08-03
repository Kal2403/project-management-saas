# Development requirements

## MongoDB

The backend requires MongoDB Atlas or a local MongoDB replica set. The
registration and login flows use transactions so the user, refresh session,
and `lastLoginAt` changes are committed atomically. MongoDB standalone does
not support these transactions.

The example environment file assumes a local replica set named `rs0`:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/project_management_saas?replicaSet=rs0
```

A reproducible local infrastructure setup, such as Docker, will be added in a
dedicated infrastructure branch. Until then, use Atlas or an already
initialized local replica set. Never commit real connection credentials.
