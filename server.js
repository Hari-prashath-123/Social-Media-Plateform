const express = require('express');
const path = require('path');
const { get, initializeDatabase, query, run } = require('./db');

const app = express();
const port = process.env.PORT || 3000;

initializeDatabase();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function formatPost(post) {
  return {
    id: post.id,
    userId: post.user_id,
    content: post.content,
    createdAt: post.created_at,
    author: {
      id: post.user_id,
      name: post.name,
      username: post.username,
      bio: post.bio,
      avatar: post.avatar
    },
    likesCount: post.likes_count,
    commentsCount: post.comments_count,
    likedByCurrentUser: Boolean(post.liked_by_current_user),
    followingAuthor: Boolean(post.following_author)
  };
}

async function getCurrentUserId(request) {
  const userId = Number(request.query.userId || request.body.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    return null;
  }

  const user = await get('SELECT id FROM users WHERE id = ?', [userId]);
  return user ? user.id : null;
}

app.get('/api/users', async (request, response) => {
  try {
    const currentUserId = Number(request.query.userId || 1);
    const users = await query(`
      SELECT
        u.id,
        u.name,
        u.username,
        u.bio,
        u.avatar,
        COALESCE(posts.post_count, 0) AS posts_count,
        COALESCE(followers.follower_count, 0) AS followers_count,
        COALESCE(following.following_count, 0) AS following_count,
        CASE WHEN relationship.follower_id IS NULL THEN 0 ELSE 1 END AS is_following
      FROM users u
      LEFT JOIN (
        SELECT user_id, COUNT(*) AS post_count
        FROM posts
        GROUP BY user_id
      ) posts ON posts.user_id = u.id
      LEFT JOIN (
        SELECT following_id, COUNT(*) AS follower_count
        FROM followers
        GROUP BY following_id
      ) followers ON followers.following_id = u.id
      LEFT JOIN (
        SELECT follower_id, COUNT(*) AS following_count
        FROM followers
        GROUP BY follower_id
      ) following ON following.follower_id = u.id
      LEFT JOIN followers relationship ON relationship.follower_id = ? AND relationship.following_id = u.id
      ORDER BY u.id ASC
    `, [currentUserId]);

    response.json({ users });
  } catch (error) {
    response.status(500).json({ error: 'Failed to load users.' });
  }
});

app.get('/api/feed', async (request, response) => {
  try {
    const currentUserId = await getCurrentUserId(request) || 1;
    const posts = await query(`
      SELECT
        p.id,
        p.user_id,
        p.content,
        p.created_at,
        u.name,
        u.username,
        u.bio,
        u.avatar,
        (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS likes_count,
        (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments_count,
        EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) AS liked_by_current_user,
        EXISTS(SELECT 1 FROM followers f WHERE f.follower_id = ? AND f.following_id = p.user_id) AS following_author
      FROM posts p
      JOIN users u ON u.id = p.user_id
      ORDER BY datetime(p.created_at) DESC, p.id DESC
    `, [currentUserId, currentUserId]);

    const formattedPosts = posts.map(formatPost);
    const comments = await query(`
      SELECT c.id, c.post_id, c.user_id, c.content, c.created_at, u.name, u.username
      FROM comments c
      JOIN users u ON u.id = c.user_id
      ORDER BY datetime(c.created_at) ASC, c.id ASC
    `);

    const commentsByPost = comments.reduce((accumulator, comment) => {
      const bucket = accumulator[comment.post_id] || [];
      bucket.push({
        id: comment.id,
        postId: comment.post_id,
        userId: comment.user_id,
        content: comment.content,
        createdAt: comment.created_at,
        author: {
          id: comment.user_id,
          name: comment.name,
          username: comment.username
        }
      });
      accumulator[comment.post_id] = bucket;
      return accumulator;
    }, {});

    response.json({
      posts: formattedPosts,
      commentsByPost
    });
  } catch (error) {
    response.status(500).json({ error: 'Failed to load feed.' });
  }
});

app.get('/api/profile/:id', async (request, response) => {
  try {
    const profileId = Number(request.params.id);
    const currentUserId = Number(request.query.userId || 1);
    const profile = await get(`
      SELECT
        u.id,
        u.name,
        u.username,
        u.bio,
        u.avatar,
        COALESCE(posts.post_count, 0) AS posts_count,
        COALESCE(followers.follower_count, 0) AS followers_count,
        COALESCE(following.following_count, 0) AS following_count,
        CASE WHEN relationship.follower_id IS NULL THEN 0 ELSE 1 END AS is_following
      FROM users u
      LEFT JOIN (
        SELECT user_id, COUNT(*) AS post_count
        FROM posts
        GROUP BY user_id
      ) posts ON posts.user_id = u.id
      LEFT JOIN (
        SELECT following_id, COUNT(*) AS follower_count
        FROM followers
        GROUP BY following_id
      ) followers ON followers.following_id = u.id
      LEFT JOIN (
        SELECT follower_id, COUNT(*) AS following_count
        FROM followers
        GROUP BY follower_id
      ) following ON following.follower_id = u.id
      LEFT JOIN followers relationship ON relationship.follower_id = ? AND relationship.following_id = u.id
      WHERE u.id = ?
    `, [currentUserId, profileId]);

    if (!profile) {
      response.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const posts = await query(`
      SELECT
        p.id,
        p.user_id,
        p.content,
        p.created_at,
        u.name,
        u.username,
        u.bio,
        u.avatar,
        (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS likes_count,
        (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments_count,
        EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) AS liked_by_current_user,
        EXISTS(SELECT 1 FROM followers f WHERE f.follower_id = ? AND f.following_id = p.user_id) AS following_author
      FROM posts p
      JOIN users u ON u.id = p.user_id
      WHERE p.user_id = ?
      ORDER BY datetime(p.created_at) DESC, p.id DESC
    `, [currentUserId, currentUserId, profileId]);

    response.json({
      profile: {
        ...profile,
        is_following: Boolean(profile.is_following)
      },
      posts: posts.map(formatPost)
    });
  } catch (error) {
    response.status(500).json({ error: 'Failed to load profile.' });
  }
});

app.post('/api/posts', async (request, response) => {
  try {
    const userId = Number(request.body.userId);
    const content = String(request.body.content || '').trim();

    if (!Number.isInteger(userId) || !content) {
      response.status(400).json({ error: 'User and content are required.' });
      return;
    }

    const user = await get('SELECT id FROM users WHERE id = ?', [userId]);
    if (!user) {
      response.status(404).json({ error: 'User not found.' });
      return;
    }

    const result = await run('INSERT INTO posts (user_id, content) VALUES (?, ?)', [userId, content]);
    response.status(201).json({ id: result.lastID });
  } catch (error) {
    response.status(500).json({ error: 'Failed to create post.' });
  }
});

app.post('/api/posts/:id/comments', async (request, response) => {
  try {
    const postId = Number(request.params.id);
    const userId = Number(request.body.userId);
    const content = String(request.body.content || '').trim();

    if (!Number.isInteger(postId) || !Number.isInteger(userId) || !content) {
      response.status(400).json({ error: 'Post, user, and content are required.' });
      return;
    }

    const post = await get('SELECT id FROM posts WHERE id = ?', [postId]);
    const user = await get('SELECT id FROM users WHERE id = ?', [userId]);
    if (!post || !user) {
      response.status(404).json({ error: 'Post or user not found.' });
      return;
    }

    const result = await run('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)', [postId, userId, content]);
    response.status(201).json({ id: result.lastID });
  } catch (error) {
    response.status(500).json({ error: 'Failed to create comment.' });
  }
});

app.post('/api/posts/:id/like', async (request, response) => {
  try {
    const postId = Number(request.params.id);
    const userId = Number(request.body.userId);

    if (!Number.isInteger(postId) || !Number.isInteger(userId)) {
      response.status(400).json({ error: 'Post and user are required.' });
      return;
    }

    const existingLike = await get('SELECT 1 FROM likes WHERE post_id = ? AND user_id = ?', [postId, userId]);
    if (existingLike) {
      await run('DELETE FROM likes WHERE post_id = ? AND user_id = ?', [postId, userId]);
      response.json({ liked: false });
      return;
    }

    await run('INSERT INTO likes (post_id, user_id) VALUES (?, ?)', [postId, userId]);
    response.json({ liked: true });
  } catch (error) {
    response.status(500).json({ error: 'Failed to like post.' });
  }
});

app.post('/api/users/:id/follow', async (request, response) => {
  try {
    const targetUserId = Number(request.params.id);
    const followerId = Number(request.body.userId);

    if (!Number.isInteger(targetUserId) || !Number.isInteger(followerId)) {
      response.status(400).json({ error: 'Target and follower are required.' });
      return;
    }

    if (targetUserId === followerId) {
      response.status(400).json({ error: 'You cannot follow yourself.' });
      return;
    }

    const existingFollow = await get('SELECT 1 FROM followers WHERE follower_id = ? AND following_id = ?', [followerId, targetUserId]);
    if (existingFollow) {
      await run('DELETE FROM followers WHERE follower_id = ? AND following_id = ?', [followerId, targetUserId]);
      response.json({ following: false });
      return;
    }

    await run('INSERT INTO followers (follower_id, following_id) VALUES (?, ?)', [followerId, targetUserId]);
    response.json({ following: true });
  } catch (error) {
    response.status(500).json({ error: 'Failed to follow user.' });
  }
});

app.get('/api/state', async (request, response) => {
  try {
    const currentUserId = Number(request.query.userId || 1);
    const user = await get('SELECT id FROM users WHERE id = ?', [currentUserId]);
    response.json({ currentUserId: user ? user.id : 1 });
  } catch (error) {
    response.status(500).json({ error: 'Failed to load app state.' });
  }
});

app.use((error, request, response, next) => {
  response.status(500).json({ error: 'Unexpected server error.' });
});

app.listen(port, () => {
  console.log(`Social Media Plateform running on http://localhost:${port}`);
});