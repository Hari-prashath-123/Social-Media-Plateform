const state = {
  currentUser: null,
  users: [],
  posts: [],
  commentsByPost: {}
};

const authPanel = document.getElementById('authPanel');
const authForm = document.getElementById('authForm');
const authStatus = document.getElementById('authStatus');
const nameInput = document.getElementById('nameInput');
const usernameInput = document.getElementById('usernameInput');
const passwordInput = document.getElementById('passwordInput');
const accountPanel = document.getElementById('accountPanel');
const currentUserLabel = document.getElementById('currentUserLabel');
const currentProfile = document.getElementById('currentProfile');
const logoutButton = document.getElementById('logoutButton');
const peoplePanel = document.getElementById('peoplePanel');
const peopleList = document.getElementById('peopleList');
const appContent = document.getElementById('appContent');
const postForm = document.getElementById('postForm');
const postContent = document.getElementById('postContent');
const postStatus = document.getElementById('postStatus');
const feed = document.getElementById('feed');
const feedCount = document.getElementById('feedCount');

function getCookie(name) {
  const cookies = document.cookie ? document.cookie.split('; ') : [];
  for (const cookie of cookies) {
    const [cookieName, ...rest] = cookie.split('=');
    if (cookieName === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return '';
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      'X-CSRFToken': getCookie('csrftoken')
    },
    credentials: 'same-origin',
    ...options
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || 'Request failed.');
  }

  return response.json();
}

function formatDate(value) {
  return new Date(value).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

function renderProfile(profile, container) {
  if (!profile) {
    container.innerHTML = '<div class="compact-profile">No profile selected.</div>';
    return;
  }

  container.innerHTML = `
    <div class="compact-profile">
      <strong>${profile.name}</strong>
      <div class="compact-meta">@${profile.username}</div>
      <p>${profile.bio || 'No bio yet.'}</p>
      <div class="compact-meta">${profile.posts_count} posts · ${profile.followers_count} followers · ${profile.following_count} following</div>
    </div>
  `;
}

function renderUsers() {
  const currentUser = state.currentUser;
  currentUserLabel.textContent = `@${currentUser.username}`;
  renderProfile(currentUser, currentProfile);

  peopleList.innerHTML = state.users
    .filter((user) => user.id !== currentUser.id)
    .map((user) => `
      <div class="person">
        <div class="person-top">
          <div>
            <h3>${user.name}</h3>
            <div class="handle">@${user.username}</div>
          </div>
          <button class="follow-button ${user.is_following ? 'secondary' : ''}" data-user-id="${user.id}">${user.is_following ? 'Unfollow' : 'Follow'}</button>
        </div>
        <p>${user.bio || 'No bio yet.'}</p>
        <div class="status">${user.followers_count} followers</div>
      </div>
    `)
    .join('');
}

function renderFeed() {
  feedCount.textContent = `${state.posts.length} post${state.posts.length === 1 ? '' : 's'}`;

  feed.innerHTML = state.posts.map((post) => {
    const comments = state.commentsByPost[post.id] || [];
    const commentsMarkup = comments.length
      ? comments.map((comment) => `
        <div class="comment">
          <strong>${comment.author.name}</strong>
          <div class="handle">@${comment.author.username}</div>
          <p>${comment.content}</p>
        </div>
      `).join('')
      : '<div class="status">No comments yet.</div>';

    return `
      <article class="post card" data-post-id="${post.id}">
        <div class="post-top">
          <div>
            <h3 class="post-author">${post.author.name}</h3>
            <p class="post-handle">@${post.author.username}</p>
          </div>
          <time class="post-time">${formatDate(post.createdAt)}</time>
        </div>
        <p class="post-content">${post.content}</p>
        <div class="post-actions">
          <button class="like-button" data-action="like">${post.likedByCurrentUser ? 'Unlike' : 'Like'} · ${post.likesCount}</button>
          <button class="toggle-comments secondary" data-action="toggle">Comments · ${post.commentsCount}</button>
        </div>
        <div class="post-management ${post.ownsPost ? '' : 'hidden'}">
          <button class="edit-button secondary" data-action="edit">Edit</button>
          <button class="delete-button danger" data-action="delete">Delete</button>
        </div>
        <div class="post-stats">${post.followingAuthor ? 'You follow this author.' : 'You do not follow this author yet.'}</div>
        <div class="comments hidden">
          <div class="comments-list">${commentsMarkup}</div>
          <form class="comment-form">
            <input type="text" class="comment-input" placeholder="Add a comment" />
            <button type="submit">Reply</button>
          </form>
        </div>
      </article>
    `;
  }).join('');
}

function setAuthenticatedView(isAuthenticated) {
  authPanel.classList.toggle('hidden', isAuthenticated);
  accountPanel.classList.toggle('hidden', !isAuthenticated);
  peoplePanel.classList.toggle('hidden', !isAuthenticated);
  appContent.classList.toggle('hidden', !isAuthenticated);
}

async function loadData() {
  const meResponse = await requestJson('/api/auth/me');

  if (!meResponse.user) {
    state.currentUser = null;
    state.users = [];
    state.posts = [];
    state.commentsByPost = {};
    setAuthenticatedView(false);
    return;
  }

  const [usersResponse, feedResponse] = await Promise.all([
    requestJson('/api/users'),
    requestJson('/api/feed')
  ]);

  state.currentUser = meResponse.user;
  state.users = usersResponse.users;
  state.posts = feedResponse.posts;
  state.commentsByPost = feedResponse.commentsByPost;

  setAuthenticatedView(true);
  renderUsers();
  renderFeed();
}

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.submitter;
  const action = button?.dataset.action || 'login';

  try {
    authStatus.textContent = action === 'register' ? 'Creating account...' : 'Signing in...';
    const payload = {
      username: usernameInput.value.trim(),
      password: passwordInput.value
    };

    if (action === 'register') {
      payload.name = nameInput.value.trim();
    }

    await requestJson(`/api/auth/${action}`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    authStatus.textContent = 'Welcome back.';
    await loadData();
  } catch (error) {
    authStatus.textContent = error.message;
  }
});

logoutButton.addEventListener('click', async () => {
  await requestJson('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) });
  state.currentUser = null;
  state.users = [];
  state.posts = [];
  state.commentsByPost = {};
  setAuthenticatedView(false);
  authStatus.textContent = 'Logged out.';
});

postForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const content = postContent.value.trim();

  if (!content) {
    postStatus.textContent = 'Write something before posting.';
    return;
  }

  try {
    postStatus.textContent = 'Publishing...';
    await requestJson('/api/posts', {
      method: 'POST',
      body: JSON.stringify({ content })
    });

    postContent.value = '';
    postStatus.textContent = 'Posted.';
    await loadData();
  } catch (error) {
    postStatus.textContent = error.message;
  }
});

peopleList.addEventListener('click', async (event) => {
  const followButton = event.target.closest('.follow-button');
  if (!followButton) return;

  const targetUserId = Number(followButton.dataset.userId);
  await requestJson(`/api/users/${targetUserId}/follow`, {
    method: 'POST',
    body: JSON.stringify({})
  });

  await loadData();
});

feed.addEventListener('click', async (event) => {
  const post = event.target.closest('.post');
  if (!post) return;

  const postId = Number(post.dataset.postId);
  const action = event.target.dataset.action;

  if (action === 'like') {
    await requestJson(`/api/posts/${postId}/like`, { method: 'POST', body: JSON.stringify({}) });
    await loadData();
    return;
  }

  if (action === 'toggle') {
    post.querySelector('.comments').classList.toggle('hidden');
    return;
  }

  if (action === 'edit') {
    const currentContent = post.querySelector('.post-content').textContent;
    const nextContent = window.prompt('Edit your post', currentContent);
    if (!nextContent || nextContent.trim() === currentContent.trim()) {
      return;
    }

    await requestJson(`/api/posts/${postId}`, {
      method: 'PATCH',
      body: JSON.stringify({ content: nextContent.trim() })
    });

    await loadData();
    return;
  }

  if (action === 'delete') {
    const confirmed = window.confirm('Delete this post?');
    if (!confirmed) {
      return;
    }

    await requestJson(`/api/posts/${postId}`, {
      method: 'DELETE',
      body: JSON.stringify({})
    });

    await loadData();
  }
});

feed.addEventListener('submit', async (event) => {
  const form = event.target.closest('.comment-form');
  if (!form) return;

  event.preventDefault();
  const post = event.target.closest('.post');
  const postId = Number(post.dataset.postId);
  const input = form.querySelector('.comment-input');
  const content = input.value.trim();

  if (!content) return;

  await requestJson(`/api/posts/${postId}/comments`, {
    method: 'POST',
    body: JSON.stringify({ content })
  });

  input.value = '';
  await loadData();

  const comments = feed.querySelector(`.post[data-post-id="${postId}"] .comments`);
  if (comments) comments.classList.remove('hidden');
});

loadData().catch((error) => {
  authStatus.textContent = error.message;
});