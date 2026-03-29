const state = {
  viewer: null,
  channels: [],
  categories: [],
  videos: [],
  filteredVideos: [],
  subscriptions: [],
  trending: [],
  queue: [],
  comments: [],
  currentCategory: 'All',
  currentSearch: '',
  activeVideo: null,
  activeComments: [],
  uploadMode: 'embed',
  authMode: 'login'
};

const elements = {
  hero: document.getElementById('hero'),
  routeBanner: document.getElementById('routeBanner'),
  videoGrid: document.getElementById('videoGrid'),
  creatorList: document.getElementById('creatorList'),
  categoryChips: document.getElementById('categoryChips'),
  trendGrid: document.getElementById('trendGrid'),
  queueList: document.getElementById('queueList'),
  commentFeed: document.getElementById('commentFeed'),
  studioStats: document.getElementById('studioStats'),
  searchForm: document.getElementById('searchForm'),
  searchInput: document.getElementById('searchInput'),
  refreshButton: document.getElementById('refreshButton'),
  watchModal: document.getElementById('watchModal'),
  watchPlayer: document.getElementById('watchPlayer'),
  watchTitle: document.getElementById('watchTitle'),
  watchDescription: document.getElementById('watchDescription'),
  watchChannel: document.getElementById('watchChannel'),
  watchViews: document.getElementById('watchViews'),
  watchLikes: document.getElementById('watchLikes'),
  watchLength: document.getElementById('watchLength'),
  watchCategory: document.getElementById('watchCategory'),
  likeButton: document.getElementById('likeButton'),
  subscribeButton: document.getElementById('subscribeButton'),
  copyLinkButton: document.getElementById('copyLinkButton'),
  commentCountTitle: document.getElementById('commentCountTitle'),
  commentForm: document.getElementById('commentForm'),
  commentContent: document.getElementById('commentContent'),
  modalComments: document.getElementById('modalComments'),
  closeModal: document.getElementById('closeModal'),
  openUploadButton: document.getElementById('openUploadButton'),
  uploadModal: document.getElementById('uploadModal'),
  closeUploadModal: document.getElementById('closeUploadModal'),
  uploadForm: document.getElementById('uploadForm'),
  uploadModeToggle: document.getElementById('uploadModeToggle'),
  uploadTitle: document.getElementById('uploadTitle'),
  uploadDescription: document.getElementById('uploadDescription'),
  uploadDuration: document.getElementById('uploadDuration'),
  uploadCategory: document.getElementById('uploadCategory'),
  uploadYoutubeId: document.getElementById('uploadYoutubeId'),
  uploadVideoFile: document.getElementById('uploadVideoFile'),
  uploadThumbnailFile: document.getElementById('uploadThumbnailFile'),
  uploadGradient: document.getElementById('uploadGradient'),
  embedFields: document.getElementById('embedFields'),
  fileFields: document.getElementById('fileFields'),
  authButton: document.getElementById('authButton'),
  viewerAvatar: document.getElementById('viewerAvatar'),
  authModal: document.getElementById('authModal'),
  closeAuthModal: document.getElementById('closeAuthModal'),
  authForm: document.getElementById('authForm'),
  authModeToggle: document.getElementById('authModeToggle'),
  authName: document.getElementById('authName'),
  authHandle: document.getElementById('authHandle'),
  authPassword: document.getElementById('authPassword'),
  menuButton: document.getElementById('menuButton'),
  sidebar: document.getElementById('sidebar'),
  subscriptionCount: document.getElementById('subscriptionCount')
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function currentPath() {
  return window.location.pathname;
}

function activeWatchIdFromPath() {
  const match = /^\/watch\/([^/]+)$/.exec(currentPath());
  return match ? match[1] : null;
}

function formatDateLabel(value) {
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

async function api(path, options) {
  const settings = options || {};
  const headers = settings.body instanceof FormData ? {} : { 'Content-Type': 'application/json' };
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...settings,
    headers: { ...headers, ...(settings.headers || {}) }
  });

  const payload = await response.json();
  if (response.ok === false) {
    const error = new Error(payload.error || 'Request failed');
    error.status = response.status;
    throw error;
  }
  return payload;
}

function routeLabel() {
  const watchId = activeWatchIdFromPath();
  if (watchId) {
    return 'Route: /watch/' + watchId;
  }
  return 'Route: /';
}

function renderRouteBanner() {
  elements.routeBanner.innerHTML = '<span class="meta-badge">' + escapeHtml(routeLabel()) + '</span>';
}

function commentCard(comment, videoTitle) {
  return `
    <article class="comment-card">
      <div class="avatar">${escapeHtml(comment.avatar)}</div>
      <div class="comment-card__body">
        <strong>${escapeHtml(comment.author)}</strong>
        <p class="comment-card__meta">${escapeHtml(videoTitle)} · ${escapeHtml(formatDateLabel(comment.createdAt))}</p>
        <p>${escapeHtml(comment.content)}</p>
      </div>
    </article>
  `;
}

function thumbStyle(video) {
  if (video.thumbnailPath) {
    return 'background-image: linear-gradient(rgba(0,0,0,0.18), rgba(0,0,0,0.3)), url(' + video.thumbnailPath + '); background-size: cover; background-position: center;';
  }
  return 'background: ' + video.thumbnailGradient + ';';
}

function syncCollectionsFromBootstrap(payload) {
  state.viewer = payload.viewer;
  state.channels = payload.channels;
  state.categories = payload.categories;
  state.videos = payload.videos;
  state.subscriptions = payload.subscriptions;
  state.trending = payload.trending;
  state.queue = payload.queue;
  state.comments = payload.comments;
}

function filterVideos() {
  const search = state.currentSearch.trim().toLowerCase();
  state.filteredVideos = state.videos.filter((video) => {
    const matchesCategory = state.currentCategory === 'All' || video.category === state.currentCategory;
    const haystack = [video.title, video.description, video.category, video.channel ? video.channel.name : '']
      .join(' ')
      .toLowerCase();
    return matchesCategory && (search.length === 0 || haystack.includes(search));
  });
}

function renderViewer() {
  const signedIn = state.viewer !== null;
  elements.viewerAvatar.classList.toggle('hidden', !signedIn);
  elements.authButton.textContent = signedIn ? 'Logout' : 'Sign in';
  elements.viewerAvatar.textContent = signedIn ? state.viewer.avatar : 'GS';
  elements.subscriptionCount.textContent = (state.subscriptions || []).length + ' active';
  elements.openUploadButton.disabled = !signedIn;
  elements.commentForm.classList.toggle('hidden', !signedIn);
  if (!signedIn) {
    elements.commentContent.value = '';
  }
}

function renderHero() {
  const featured = state.filteredVideos[0] || state.videos[0];
  if (!featured) {
    elements.hero.innerHTML = '<div class="empty-state">No videos found for this filter.</div>';
    return;
  }

  elements.hero.innerHTML = `
    <div class="hero__grid">
      <div class="hero__meta">
        <p class="section-heading__eyebrow">Featured premiere</p>
        <h2>${escapeHtml(featured.title)}</h2>
        <p>${escapeHtml(featured.description)}</p>
        <div class="watch-stats">
          <span>${escapeHtml(featured.channel ? featured.channel.name : 'Unknown channel')}</span>
          <span>${escapeHtml(featured.viewsLabel)}</span>
          <span>${escapeHtml(featured.duration)}</span>
          <span>${escapeHtml(featured.category)}</span>
        </div>
        <div class="watch-actions">
          <button class="ghost-pill ghost-pill--dark" id="heroPlayButton">Play now</button>
          <button class="ghost-pill" id="heroFocusButton">Focus on ${escapeHtml(featured.category)}</button>
        </div>
      </div>
      <div class="hero__art">
        <div class="hero__screen">
          <div class="hero__screen-top">
            <div class="hero__bars"><span></span><span></span><span></span></div>
            <span>${escapeHtml(featured.duration)}</span>
          </div>
          <div class="hero__preview">
            <div class="hero__play"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('heroPlayButton').addEventListener('click', () => openVideo(featured.id, true));
  document.getElementById('heroFocusButton').addEventListener('click', () => {
    state.currentCategory = featured.category;
    renderAll();
  });
}

function renderCategories() {
  elements.categoryChips.innerHTML = state.categories
    .map((category) => `
      <button class="chip ${category === state.currentCategory ? 'chip--active' : ''}" data-category="${escapeHtml(category)}">
        ${escapeHtml(category)}
      </button>
    `)
    .join('');

  Array.from(elements.categoryChips.querySelectorAll('[data-category]')).forEach((button) => {
    button.addEventListener('click', () => {
      state.currentCategory = button.dataset.category;
      renderAll();
    });
  });
}

function renderVideos() {
  if (state.filteredVideos.length === 0) {
    elements.videoGrid.innerHTML = '<div class="empty-state">No videos matched that search. Try a broader term or switch categories.</div>';
    return;
  }

  elements.videoGrid.innerHTML = state.filteredVideos
    .map((video) => `
      <article class="video-card" data-id="${escapeHtml(video.id)}">
        <div class="video-card__thumb" style="${thumbStyle(video)}">
          <div class="video-card__thumb-head">
            <div class="video-card__bars"><span></span><span></span><span></span></div>
            <span>${escapeHtml(video.duration)}</span>
          </div>
        </div>
        <div class="video-card__body">
          <h3>${escapeHtml(video.title)}</h3>
          <div class="video-card__meta">
            <div>
              <p>${escapeHtml(video.channel ? video.channel.name : 'Unknown channel')}</p>
              <p class="comment-card__meta">${escapeHtml(video.viewsLabel)} · ${escapeHtml(video.uploadedLabel)}</p>
            </div>
            <span class="meta-badge">${escapeHtml(video.commentCount)} comments</span>
          </div>
        </div>
      </article>
    `)
    .join('');

  Array.from(elements.videoGrid.querySelectorAll('[data-id]')).forEach((card) => {
    card.addEventListener('click', () => openVideo(card.dataset.id, true));
  });
}

function renderCreators() {
  const list = state.subscriptions.length > 0 ? state.subscriptions : state.channels.slice(0, 4);
  elements.creatorList.innerHTML = list
    .map((channel) => `
      <article class="creator-card">
        <div class="watch-channel__top">
          <div class="avatar">${escapeHtml(channel.avatar)}</div>
          <div>
            <strong>${escapeHtml(channel.name)}</strong>
            <p>${escapeHtml(channel.handle)}</p>
          </div>
        </div>
      </article>
    `)
    .join('');
}

function renderTrending() {
  elements.trendGrid.innerHTML = state.trending
    .map((video) => `
      <article class="trend-card" data-id="${escapeHtml(video.id)}">
        <div class="trend-card__body">
          <div class="trend-card__top">
            <strong>${escapeHtml(video.category)}</strong>
            <span>${escapeHtml(video.viewsLabel)}</span>
          </div>
          <h3>${escapeHtml(video.title)}</h3>
          <p>${escapeHtml(video.channel ? video.channel.name : 'Unknown channel')}</p>
        </div>
      </article>
    `)
    .join('');

  Array.from(elements.trendGrid.querySelectorAll('[data-id]')).forEach((card) => {
    card.addEventListener('click', () => openVideo(card.dataset.id, true));
  });
}

function renderQueue() {
  elements.queueList.innerHTML = state.queue
    .map((video) => `
      <article class="queue-card" data-id="${escapeHtml(video.id)}">
        <div class="queue-card__top">
          <div>
            <strong>${escapeHtml(video.title)}</strong>
            <p>${escapeHtml(video.channel ? video.channel.name : 'Unknown channel')}</p>
          </div>
          <span>${escapeHtml(video.duration)}</span>
        </div>
      </article>
    `)
    .join('');

  Array.from(elements.queueList.querySelectorAll('[data-id]')).forEach((card) => {
    card.addEventListener('click', () => openVideo(card.dataset.id, true));
  });
}

function renderCommentFeed() {
  if (state.comments.length === 0) {
    elements.commentFeed.innerHTML = '<div class="empty-state">Comments will show up here as viewers respond to videos.</div>';
    return;
  }

  const videoLookup = new Map(state.videos.map((video) => [video.id, video.title]));
  elements.commentFeed.innerHTML = state.comments
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 6)
    .map((comment) => commentCard(comment, videoLookup.get(comment.videoId) || 'Video'))
    .join('');
}

function renderStudioStats() {
  const totalViews = state.videos.reduce((sum, video) => sum + (video.views || 0), 0);
  const totalLikes = state.videos.reduce((sum, video) => sum + (video.likes || 0), 0);
  const totalComments = state.videos.reduce((sum, video) => sum + (video.commentCount || 0), 0);
  const stats = [
    { label: 'Videos', value: state.videos.length },
    { label: 'Views', value: totalViews.toLocaleString('en-US') },
    { label: 'Likes', value: totalLikes.toLocaleString('en-US') },
    { label: 'Comments', value: totalComments.toLocaleString('en-US') }
  ];

  elements.studioStats.innerHTML = stats
    .map((item) => `
      <article class="studio-stat">
        <div class="studio-stat__top">
          <strong>${escapeHtml(item.label)}</strong>
          <span>${escapeHtml(String(item.value))}</span>
        </div>
        <p>${state.viewer ? 'Live data for your signed-in experience.' : 'Sign in to create a personal channel and upload videos.'}</p>
      </article>
    `)
    .join('');
}

function renderUploadMode() {
  Array.from(elements.uploadModeToggle.querySelectorAll('[data-upload-mode]')).forEach((button) => {
    button.classList.toggle('chip--active', button.dataset.uploadMode === state.uploadMode);
  });
  elements.embedFields.classList.toggle('hidden', state.uploadMode !== 'embed');
  elements.fileFields.classList.toggle('hidden', state.uploadMode !== 'upload');
  elements.uploadYoutubeId.required = state.uploadMode === 'embed';
  elements.uploadVideoFile.required = state.uploadMode === 'upload';
}

function renderAuthMode() {
  Array.from(elements.authModeToggle.querySelectorAll('[data-auth-mode]')).forEach((button) => {
    button.classList.toggle('chip--active', button.dataset.authMode === state.authMode);
  });
  elements.authName.classList.toggle('hidden', state.authMode !== 'signup');
  elements.authName.required = state.authMode === 'signup';
}

function renderModalComments() {
  elements.commentCountTitle.textContent = state.activeComments.length + ' comments';
  if (state.activeComments.length === 0) {
    elements.modalComments.innerHTML = '<div class="empty-state">No comments yet. Start the conversation.</div>';
    return;
  }
  elements.modalComments.innerHTML = state.activeComments.map((comment) => commentCard(comment, state.activeVideo.title)).join('');
}

function renderWatchPanel() {
  if (state.activeVideo === null) {
    return;
  }
  const video = state.activeVideo;
  if (video.type === 'upload' && video.videoPath) {
    elements.watchPlayer.innerHTML = `<video controls autoplay playsinline src="${video.videoPath}"></video>`;
  } else {
    elements.watchPlayer.innerHTML = `
      <iframe
        src="https://www.youtube.com/embed/${escapeHtml(video.youtubeId)}?autoplay=1&rel=0"
        title="${escapeHtml(video.title)}"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowfullscreen>
      </iframe>
    `;
  }

  elements.watchTitle.textContent = video.title;
  elements.watchDescription.textContent = video.description;
  elements.watchViews.textContent = video.viewsLabel;
  elements.watchLikes.textContent = video.likesLabel + ' likes';
  elements.watchLength.textContent = video.duration;
  elements.watchCategory.textContent = video.category;
  elements.likeButton.textContent = video.viewerLiked ? 'Liked' : 'Like';
  elements.subscribeButton.textContent = video.channel && video.channel.subscribed ? 'Subscribed' : 'Subscribe';
  elements.watchChannel.innerHTML = `
    <div class="watch-channel__top">
      <div>
        <strong>${escapeHtml(video.channel ? video.channel.name : 'Unknown channel')}</strong>
        <p>${escapeHtml(video.channel ? video.channel.subscribersLabel : 'Unknown channel')}</p>
      </div>
      <div class="avatar">${escapeHtml(video.channel ? video.channel.avatar : 'NA')}</div>
    </div>
  `;
  renderModalComments();
}

function mergeVideo(updated) {
  state.videos = state.videos.map((video) => video.id === updated.id ? updated : video);
  state.trending = state.videos.slice().sort((a, b) => b.views - a.views).slice(0, 4);
  state.queue = state.queue.map((video) => video.id === updated.id ? updated : video);
}

async function refreshBootstrap(openRouteVideo) {
  const payload = await api('/api/bootstrap');
  syncCollectionsFromBootstrap(payload);
  renderAll();
  if (openRouteVideo) {
    const watchId = activeWatchIdFromPath();
    if (watchId) {
      await openVideo(watchId, false);
    }
  }
}

function renderAll() {
  filterVideos();
  renderRouteBanner();
  renderViewer();
  renderHero();
  renderCategories();
  renderVideos();
  renderCreators();
  renderTrending();
  renderQueue();
  renderCommentFeed();
  renderStudioStats();
  renderUploadMode();
  renderAuthMode();
}

async function openVideo(videoId, updateRoute) {
  try {
    const payload = await api('/api/videos/' + videoId);
    state.activeVideo = payload.video;
    state.activeComments = payload.video.comments || [];
    renderWatchPanel();
    elements.watchModal.showModal();
    if (updateRoute) {
      history.pushState({}, '', payload.video.watchPath);
      renderRouteBanner();
    }
    const viewUpdate = await api('/api/videos/' + videoId + '/view', { method: 'POST' });
    state.activeVideo.views = viewUpdate.views;
    state.activeVideo.viewsLabel = viewUpdate.viewsLabel;
    mergeVideo(state.activeVideo);
    renderWatchPanel();
    renderVideos();
    renderTrending();
    renderStudioStats();
  } catch (error) {
    elements.videoGrid.innerHTML = '<div class="empty-state">' + escapeHtml(error.message) + '</div>';
  }
}

function closeVideo(updateRoute) {
  elements.watchPlayer.innerHTML = '';
  elements.watchModal.close();
  state.activeVideo = null;
  state.activeComments = [];
  if (updateRoute) {
    history.pushState({}, '', '/');
    renderRouteBanner();
  }
}

async function ensureAuthenticated() {
  if (state.viewer) {
    return true;
  }
  elements.authModal.showModal();
  return false;
}

async function handleLike() {
  if (await ensureAuthenticated() === false || !state.activeVideo) {
    return;
  }
  try {
    const payload = await api('/api/videos/' + state.activeVideo.id + '/like', { method: 'POST' });
    state.activeVideo.likes = payload.likes;
    state.activeVideo.likesLabel = payload.likesLabel;
    state.activeVideo.viewerLiked = payload.viewerLiked;
    mergeVideo(state.activeVideo);
    renderWatchPanel();
    renderStudioStats();
  } catch (error) {
    if (error.status === 401) {
      elements.authModal.showModal();
    }
  }
}

async function handleSubscribe() {
  if (await ensureAuthenticated() === false || !state.activeVideo || !state.activeVideo.channel) {
    return;
  }
  try {
    const payload = await api('/api/channels/' + state.activeVideo.channel.id + '/subscribe', { method: 'POST' });
    state.channels = state.channels.map((channel) => channel.id === payload.channel.id ? payload.channel : channel);
    state.videos = state.videos.map((video) => {
      if (video.channel && video.channel.id === payload.channel.id) {
        return { ...video, channel: payload.channel };
      }
      return video;
    });
    state.subscriptions = state.channels.filter((channel) => channel.subscribed);
    if (state.activeVideo.channel.id === payload.channel.id) {
      state.activeVideo.channel = payload.channel;
    }
    renderAll();
    renderWatchPanel();
  } catch (error) {
    if (error.status === 401) {
      elements.authModal.showModal();
    }
  }
}

async function submitComment(event) {
  event.preventDefault();
  if (await ensureAuthenticated() === false || !state.activeVideo) {
    return;
  }
  try {
    const payload = await api('/api/videos/' + state.activeVideo.id + '/comments', {
      method: 'POST',
      body: JSON.stringify({ content: elements.commentContent.value })
    });
    state.activeComments.unshift(payload.comment);
    state.comments.unshift(payload.comment);
    state.activeVideo.commentCount += 1;
    mergeVideo(state.activeVideo);
    elements.commentContent.value = '';
    renderModalComments();
    renderCommentFeed();
    renderVideos();
    renderStudioStats();
  } catch (error) {
    if (error.status === 401) {
      elements.authModal.showModal();
    }
  }
}

async function submitUpload(event) {
  event.preventDefault();
  if (await ensureAuthenticated() === false) {
    return;
  }
  const formData = new FormData();
  formData.append('sourceType', state.uploadMode);
  formData.append('title', elements.uploadTitle.value);
  formData.append('description', elements.uploadDescription.value);
  formData.append('duration', elements.uploadDuration.value);
  formData.append('category', elements.uploadCategory.value);
  formData.append('youtubeId', elements.uploadYoutubeId.value);
  formData.append('thumbnailGradient', elements.uploadGradient.value);
  if (elements.uploadVideoFile.files[0]) {
    formData.append('videoFile', elements.uploadVideoFile.files[0]);
  }
  if (elements.uploadThumbnailFile.files[0]) {
    formData.append('thumbnailFile', elements.uploadThumbnailFile.files[0]);
  }

  try {
    const payload = await api('/api/videos/upload', { method: 'POST', body: formData });
    state.videos.unshift(payload.video);
    state.queue.unshift(payload.video);
    if (!state.categories.includes(payload.video.category)) {
      state.categories.push(payload.video.category);
    }
    state.trending = state.videos.slice().sort((a, b) => b.views - a.views).slice(0, 4);
    elements.uploadForm.reset();
    renderAll();
    elements.uploadModal.close();
  } catch (error) {
    alert(error.message);
  }
}

async function submitAuth(event) {
  event.preventDefault();
  const endpoint = state.authMode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
  const body = state.authMode === 'signup'
    ? {
        name: elements.authName.value,
        handle: elements.authHandle.value,
        password: elements.authPassword.value
      }
    : {
        handle: elements.authHandle.value,
        password: elements.authPassword.value
      };
  try {
    await api(endpoint, { method: 'POST', body: JSON.stringify(body) });
    elements.authForm.reset();
    elements.authModal.close();
    await refreshBootstrap(false);
  } catch (error) {
    alert(error.message);
  }
}

async function handleAuthButton() {
  if (state.viewer) {
    await api('/api/auth/logout', { method: 'POST' });
    await refreshBootstrap(false);
    closeVideo(true);
    return;
  }
  elements.authModal.showModal();
}

function handleCopyLink() {
  if (!state.activeVideo) {
    return;
  }
  const url = window.location.origin + '/watch/' + state.activeVideo.id;
  navigator.clipboard.writeText(url).then(() => {
    elements.copyLinkButton.textContent = 'Copied';
    window.setTimeout(() => {
      elements.copyLinkButton.textContent = 'Copy link';
    }, 1200);
  });
}

function handlePopState() {
  const watchId = activeWatchIdFromPath();
  renderRouteBanner();
  if (watchId) {
    openVideo(watchId, false);
  } else if (elements.watchModal.open) {
    closeVideo(false);
  }
}

function refreshFeed() {
  state.videos = state.videos.slice().sort(() => Math.random() - 0.5);
  renderAll();
}

elements.searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  state.currentSearch = elements.searchInput.value;
  renderAll();
});

elements.refreshButton.addEventListener('click', refreshFeed);
elements.closeModal.addEventListener('click', () => closeVideo(true));
elements.likeButton.addEventListener('click', handleLike);
elements.subscribeButton.addEventListener('click', handleSubscribe);
elements.copyLinkButton.addEventListener('click', handleCopyLink);
elements.commentForm.addEventListener('submit', submitComment);
elements.openUploadButton.addEventListener('click', async () => {
  if (await ensureAuthenticated()) {
    elements.uploadModal.showModal();
  }
});
elements.closeUploadModal.addEventListener('click', () => elements.uploadModal.close());
elements.uploadForm.addEventListener('submit', submitUpload);
elements.authButton.addEventListener('click', handleAuthButton);
elements.closeAuthModal.addEventListener('click', () => elements.authModal.close());
elements.authForm.addEventListener('submit', submitAuth);
elements.menuButton.addEventListener('click', () => elements.sidebar.classList.toggle('is-open'));

Array.from(elements.uploadModeToggle.querySelectorAll('[data-upload-mode]')).forEach((button) => {
  button.addEventListener('click', () => {
    state.uploadMode = button.dataset.uploadMode;
    renderUploadMode();
  });
});

Array.from(elements.authModeToggle.querySelectorAll('[data-auth-mode]')).forEach((button) => {
  button.addEventListener('click', () => {
    state.authMode = button.dataset.authMode;
    renderAuthMode();
  });
});

elements.watchModal.addEventListener('click', (event) => {
  if (event.target === elements.watchModal) {
    closeVideo(true);
  }
});

elements.uploadModal.addEventListener('click', (event) => {
  if (event.target === elements.uploadModal) {
    elements.uploadModal.close();
  }
});

elements.authModal.addEventListener('click', (event) => {
  if (event.target === elements.authModal) {
    elements.authModal.close();
  }
});

window.addEventListener('popstate', handlePopState);

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && elements.watchModal.open) {
    closeVideo(true);
  }
});

api('/api/bootstrap')
  .then((payload) => {
    syncCollectionsFromBootstrap(payload);
    renderAll();
    const watchId = activeWatchIdFromPath();
    if (watchId) {
      return openVideo(watchId, false);
    }
    return null;
  })
  .catch((error) => {
    elements.videoGrid.innerHTML = '<div class="empty-state">' + escapeHtml(error.message) + '</div>';
  });
