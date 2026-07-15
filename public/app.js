const state = {
  currentUserId: 1,
  commentsByPost: {},
  posts: [],
  users: []
};

const currentUserSelect = document.getElementById('currentUserSelect');
const currentProfile = document.getElementById('currentProfile');
const peopleList = document.getElementById('peopleList');
const feed = document.getElementById('feed');
const feedCount = document.getElementById('feedCount');
const postForm = document.getElementById('postForm');
const postContent = document.getElementById('postContent');
const postStatus = document.getElementById('postStatus');

function formatDate(value) {
  return new Date(value).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json'
    },
    ...options
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || 'Request failed.');
  }

  return response.json();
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
  currentUserSelect.innerHTML = state.users
    .map((user) => `<option value="${user.id}" ${user.id === state.currentUserId ? 'selected' : ''}>${user.name}</option>`)
    .join('');

  const currentProfileData = state.users.find((user) => user.id === state.currentUserId);
  renderProfile(currentProfileData, currentProfile);

  peopleList.innerHTML = state.users
    .filter((user) => user.id !== state.currentUserId)
    .map((user) => `
      <div class="person">
        <div class="person-top">
          <div>
            <h3>${user.name}</h3>
            <div class="handle">@${user.username}</div>
          </div>
          <button class="follow-button" data-user-id="${user.id}">${user.is_following ? 'Unfollow' : 'Follow'}</button>
        </div>
        <p>${user.bio || 'No bio yet.'}</p>
        <div class="status">${user.followers_count} followers</div>
      </div>
    `)
    .join('');
}

function renderFeed() {
  feedCount.textContent = `${state.posts.length} post${state.posts.length === 1 ? '' : 's'}`;

  feed.innerHTML = state.posts
    .map((post) => {
      const comments = state.commentsByPost[post.id] || [];
      const commentsMarkup = comments.length
        ? comments
            .map(
              (comment) => `
                <div class="comment">
                  <strong>${comment.author.name}</strong>
                  <div class="handle">@${comment.author.username}</div>
                  <p>${comment.content}</p>
                </div>
              `
            )
            .join('')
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
            <button class="toggle-comments" data-action="toggle">Comments · ${post.commentsCount}</button>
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
    })
    .join('');
}

async function loadState() {
  const stateResponse = await requestJson(`/api/state?userId=${state.currentUserId}`);
  state.currentUserId = stateResponse.currentUserId;

  const [usersResponse, feedResponse] = await Promise.all([
    requestJson(`/api/users?userId=${state.currentUserId}`),
    requestJson(`/api/feed?userId=${state.currentUserId}`)
  ]);

  state.users = usersResponse.users;
  state.posts = feedResponse.posts;
  state.commentsByPost = feedResponse.commentsByPost;

  renderUsers();
  renderFeed();
}

currentUserSelect.addEventListener('change', async (event) => {
  state.currentUserId = Number(event.target.value);
  await loadState();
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
      body: JSON.stringify({
        userId: state.currentUserId,
        content
      })
    });

    postContent.value = '';
    postStatus.textContent = 'Posted.';
    await loadState();
  } catch (error) {
    postStatus.textContent = error.message;
  }
});

peopleList.addEventListener('click', async (event) => {
  const followButton = event.target.closest('.follow-button');
  if (!followButton) {
    return;
  }

  const targetUserId = Number(followButton.dataset.userId);
  await requestJson(`/api/users/${targetUserId}/follow`, {
    method: 'POST',
    body: JSON.stringify({ userId: state.currentUserId })
  });

  await loadState();
});

feed.addEventListener('click', async (event) => {
  const post = event.target.closest('.post');
  if (!post) {
    return;
  }

  const postId = Number(post.dataset.postId);
  const action = event.target.dataset.action;

  if (action === 'like') {
    await requestJson(`/api/posts/${postId}/like`, {
      method: 'POST',
      body: JSON.stringify({ userId: state.currentUserId })
    });

    await loadState();
    return;
  }

  if (action === 'toggle') {
    const comments = post.querySelector('.comments');
    comments.classList.toggle('hidden');
  }
});

feed.addEventListener('submit', async (event) => {
  const form = event.target.closest('.comment-form');
  if (!form) {
    return;
  }

  event.preventDefault();
  const post = event.target.closest('.post');
  const postId = Number(post.dataset.postId);
  const input = form.querySelector('.comment-input');
  const content = input.value.trim();

  if (!content) {
    return;
  }

  await requestJson(`/api/posts/${postId}/comments`, {
    method: 'POST',
    body: JSON.stringify({
      userId: state.currentUserId,
      content
    })
  });

  input.value = '';
  await loadState();

  const updatedPost = feed.querySelector(`.post[data-post-id="${postId}"] .comments`);
  if (updatedPost) {
    updatedPost.classList.remove('hidden');
  }
});

loadState().catch((error) => {
  postStatus.textContent = error.message;
});