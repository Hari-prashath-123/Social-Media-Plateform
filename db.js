const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const dbPath = path.join(__dirname, 'social.db');
const db = new sqlite3.Database(dbPath);

function initializeDatabase() {
  db.serialize(() => {
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        username TEXT NOT NULL UNIQUE,
        bio TEXT DEFAULT '',
        avatar TEXT DEFAULT ''
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        post_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (post_id) REFERENCES posts (id),
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS followers (
        follower_id INTEGER NOT NULL,
        following_id INTEGER NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (follower_id, following_id),
        FOREIGN KEY (follower_id) REFERENCES users (id),
        FOREIGN KEY (following_id) REFERENCES users (id)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS likes (
        user_id INTEGER NOT NULL,
        post_id INTEGER NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, post_id),
        FOREIGN KEY (user_id) REFERENCES users (id),
        FOREIGN KEY (post_id) REFERENCES posts (id)
      )
    `);

    const seedUsers = [
      ['Ava Stone', 'ava', 'Designing products and building in public.', ''],
      ['Noah Reed', 'noah', 'Full-stack builder. Coffee first, code second.', ''],
      ['Mia Chen', 'mia', 'Sharing experiments, lessons, and small wins.', '']
    ];

    seedUsers.forEach(([name, username, bio, avatar]) => {
      db.run(
        `INSERT OR IGNORE INTO users (name, username, bio, avatar) VALUES (?, ?, ?, ?)`,
        [name, username, bio, avatar]
      );
    });

    db.get(`SELECT COUNT(*) AS count FROM posts`, (error, row) => {
      if (error || row.count > 0) {
        return;
      }

      db.run(`INSERT INTO posts (user_id, content) VALUES (1, 'Launching a mini social app today. Profiles, posts, comments, likes, and follows all in one place.')`);
      db.run(`INSERT INTO posts (user_id, content) VALUES (2, 'Built the first version with Express and SQLite. Keeping the stack intentionally small.')`);
      db.run(`INSERT INTO posts (user_id, content) VALUES (3, 'The cleanest prototype is the one you can ship in a single sitting.')`);
    });
  });
}

function query(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(rows);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(row);
    });
  });
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function handleRun(error) {
      if (error) {
        reject(error);
        return;
      }

      resolve(this);
    });
  });
}

module.exports = {
  db,
  get,
  initializeDatabase,
  query,
  run
};