const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DB_PATH = path.join(ROOT, 'data', 'db.json');
const UPLOADS_ROOT = path.join(ROOT, 'uploads');
const VIDEO_UPLOADS = path.join(UPLOADS_ROOT, 'videos');
const THUMB_UPLOADS = path.join(UPLOADS_ROOT, 'thumbnails');
const sessions = new Map();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime'
};

ensureDir(UPLOADS_ROOT);
ensureDir(VIDEO_UPLOADS);
ensureDir(THUMB_UPLOADS);

function ensureDir(target) {
  if (fs.existsSync(target) === false) {
    fs.mkdirSync(target, { recursive: true });
  }
}

function readDb() {
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

function writeDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function sendJson(res, statusCode, payload, extraHeaders) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(extraHeaders || {})
  });
  res.end(JSON.stringify(payload));
}

function sendText(res, statusCode, message, extraHeaders) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    ...(extraHeaders || {})
  });
  res.end(message);
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  return raw.split(';').reduce((acc, pair) => {
    const pieces = pair.trim().split('=');
    if (pieces[0]) {
      acc[pieces[0]] = decodeURIComponent(pieces.slice(1).join('='));
    }
    return acc;
  }, {});
}

function createSession(userId) {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { userId, createdAt: Date.now() });
  return token;
}

function destroySession(req) {
  const cookies = parseCookies(req);
  if (cookies.streamsphere_session) {
    sessions.delete(cookies.streamsphere_session);
  }
}

function sessionCookie(token) {
  return 'streamsphere_session=' + token + '; Path=/; HttpOnly; SameSite=Lax';
}

function clearSessionCookie() {
  return 'streamsphere_session=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax';
}

function getCurrentUser(req, db) {
  const cookies = parseCookies(req);
  const token = cookies.streamsphere_session;
  if (!token) {
    return null;
  }
  const session = sessions.get(token);
  if (!session) {
    return null;
  }
  return db.users.find((user) => user.id === session.userId) || null;
}

function avatarFromName(name) {
  const letters = String(name || 'Guest')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return letters || 'GS';
}

function uniqueHandle(baseHandle, db) {
  let handle = baseHandle.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (!handle) {
    handle = 'creator';
  }
  let candidate = '@' + handle;
  let index = 1;
  const taken = new Set(db.users.map((user) => user.handle.toLowerCase()));
  const takenChannelHandles = new Set(db.channels.map((channel) => channel.handle.toLowerCase()));
  while (taken.has(candidate) || takenChannelHandles.has(candidate)) {
    candidate = '@' + handle + index;
    index += 1;
  }
  return candidate;
}

function formatCount(value) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(value || 0);
}

function formatRelativeTime(isoString) {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const minutes = Math.max(0, Math.floor(diffMs / 60000));
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) {
    return days === 1 ? '1 day ago' : days + ' days ago';
  }
  if (hours > 0) {
    return hours === 1 ? '1 hour ago' : hours + ' hours ago';
  }
  return minutes <= 1 ? 'Just now' : minutes + ' minutes ago';
}

function readRequestBody(req, limitBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function parseJsonBody(req) {
  const buffer = await readRequestBody(req, 1024 * 1024);
  if (buffer.length === 0) {
    return {};
  }
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch (error) {
    throw new Error('Invalid JSON body');
  }
}

async function parseMultipartBody(req) {
  const contentType = req.headers['content-type'] || '';
  const match = /boundary=([^;]+)/i.exec(contentType);
  if (!match) {
    throw new Error('Missing multipart boundary');
  }

  const boundary = '--' + match[1];
  const buffer = await readRequestBody(req, 80 * 1024 * 1024);
  const raw = buffer.toString('latin1');
  const parts = raw.split(boundary).slice(1, -1);
  const fields = {};
  const files = {};

  parts.forEach((part) => {
    let value = part;
    if (value.startsWith('\r\n')) {
      value = value.slice(2);
    }
    if (value.endsWith('\r\n')) {
      value = value.slice(0, -2);
    }

    const headerIndex = value.indexOf('\r\n\r\n');
    if (headerIndex === -1) {
      return;
    }

    const headerText = value.slice(0, headerIndex);
    const bodyText = value.slice(headerIndex + 4);
    const headers = headerText.split('\r\n').reduce((acc, line) => {
      const separator = line.indexOf(':');
      if (separator !== -1) {
        acc[line.slice(0, separator).toLowerCase()] = line.slice(separator + 1).trim();
      }
      return acc;
    }, {});

    const disposition = headers['content-disposition'] || '';
    const nameMatch = /name="([^"]+)"/.exec(disposition);
    const fileMatch = /filename="([^"]*)"/.exec(disposition);
    if (!nameMatch) {
      return;
    }

    const fieldName = nameMatch[1];
    if (fileMatch && fileMatch[1]) {
      files[fieldName] = {
        filename: path.basename(fileMatch[1]).replace(/[^a-zA-Z0-9._-]/g, '_'),
        contentType: headers['content-type'] || 'application/octet-stream',
        buffer: Buffer.from(bodyText, 'latin1')
      };
    } else {
      fields[fieldName] = bodyText;
    }
  });

  return { fields, files };
}

function extensionForFile(file) {
  const source = file.filename || '';
  const explicit = path.extname(source);
  if (explicit) {
    return explicit.toLowerCase();
  }
  const map = {
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'video/quicktime': '.mov',
    'image/png': '.png',
    'image/jpeg': '.jpg'
  };
  return map[file.contentType] || '';
}

function persistUpload(file, targetDir, prefix) {
  const extension = extensionForFile(file);
  const filename = prefix + '-' + Date.now() + '-' + crypto.randomBytes(4).toString('hex') + extension;
  const target = path.join(targetDir, filename);
  fs.writeFileSync(target, file.buffer);
  return '/uploads/' + path.basename(targetDir) + '/' + filename;
}

function enrichChannel(channel, viewer) {
  return {
    ...channel,
    subscribed: viewer ? viewer.subscriptions.includes(channel.id) : false,
    subscribersLabel: formatCount(channel.subscribers) + ' subscribers'
  };
}

function enrichVideo(video, db, viewer) {
  const channel = db.channels.find((item) => item.id === video.channelId) || null;
  const comments = db.comments.filter((comment) => comment.videoId === video.id);
  const liked = viewer ? viewer.likedVideoIds.includes(video.id) : false;

  return {
    ...video,
    channel: channel ? enrichChannel(channel, viewer) : null,
    commentCount: comments.length,
    comments,
    viewerLiked: liked,
    viewsLabel: formatCount(video.views) + ' views',
    likesLabel: formatCount(video.likes),
    uploadedLabel: formatRelativeTime(video.uploadedAt),
    watchPath: '/watch/' + video.id
  };
}

function bootstrapPayload(db, viewer) {
  const videos = db.videos
    .slice()
    .sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))
    .map((video) => enrichVideo(video, db, viewer));

  const featured = videos.find((video) => video.featured) || videos[0] || null;
  const trending = videos.slice().sort((a, b) => b.views - a.views).slice(0, 4);
  const queueSource = db.playlists[0] ? db.playlists[0].videoIds : [];
  const queue = queueSource.map((id) => videos.find((video) => video.id === id)).filter(Boolean);

  return {
    viewer: viewer ? {
      id: viewer.id,
      name: viewer.name,
      handle: viewer.handle,
      avatar: viewer.avatar,
      channelId: viewer.channelId
    } : null,
    categories: ['All'].concat(Array.from(new Set(db.videos.map((video) => video.category)))),
    channels: db.channels.map((channel) => enrichChannel(channel, viewer)),
    subscriptions: viewer ? db.channels.filter((channel) => viewer.subscriptions.includes(channel.id)).map((channel) => enrichChannel(channel, viewer)) : [],
    featured,
    videos,
    trending,
    queue,
    comments: db.comments.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  };
}

function serveFile(reqPath, res) {
  const normalized = reqPath === '/' || reqPath.startsWith('/watch/') ? '/index.html' : reqPath;
  const relativePath = normalized.replace(/^\//, '');
  const filePath = path.join(ROOT, relativePath);
  if (filePath.startsWith(ROOT) === false) {
    sendText(res, 403, 'Forbidden');
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendText(res, 404, 'Not found');
      return;
    }
    const extension = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[extension] || 'application/octet-stream' });
    res.end(content);
  });
}

function requireAuth(res, viewer) {
  if (!viewer) {
    sendJson(res, 401, { error: 'Sign in required' });
    return false;
  }
  return true;
}

function sendNotFound(res) {
  sendJson(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, 'http://localhost');
  const pathname = parsedUrl.pathname;
  const pathParts = pathname.split('/').filter(Boolean);

  try {
    const db = readDb();
    const viewer = getCurrentUser(req, db);

    if (req.method === 'GET' && pathname === '/api/bootstrap') {
      sendJson(res, 200, bootstrapPayload(db, viewer));
      return;
    }

    if (req.method === 'GET' && pathname === '/api/auth/session') {
      sendJson(res, 200, { viewer: viewer ? { id: viewer.id, name: viewer.name, handle: viewer.handle, avatar: viewer.avatar, channelId: viewer.channelId } : null });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await parseJsonBody(req);
      const handle = String(body.handle || '').trim().toLowerCase();
      const password = String(body.password || '');
      const user = db.users.find((item) => item.handle.toLowerCase() === handle);
      if (!user || user.passwordHash !== hashPassword(password)) {
        sendJson(res, 401, { error: 'Invalid handle or password' });
        return;
      }
      const token = createSession(user.id);
      sendJson(res, 200, {
        viewer: { id: user.id, name: user.name, handle: user.handle, avatar: user.avatar, channelId: user.channelId }
      }, { 'Set-Cookie': sessionCookie(token) });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/auth/signup') {
      const body = await parseJsonBody(req);
      const name = String(body.name || '').trim();
      const password = String(body.password || '');
      const requestedHandle = String(body.handle || '').trim();
      if (!name || password.length < 4) {
        sendJson(res, 400, { error: 'Name and password are required. Password should be at least 4 characters.' });
        return;
      }

      const handle = uniqueHandle(requestedHandle || name, db);
      const userId = 'user-' + Date.now();
      const channelId = 'channel-' + Date.now();
      const user = {
        id: userId,
        name,
        handle,
        avatar: avatarFromName(name),
        passwordHash: hashPassword(password),
        channelId,
        subscriptions: [],
        likedVideoIds: [],
        createdAt: new Date().toISOString()
      };
      const channel = {
        id: channelId,
        name: name + ' Channel',
        handle: handle + 'channel',
        avatar: user.avatar,
        subscribers: 0,
        verified: false,
        description: 'A newly created StreamSphere channel.'
      };
      db.users.push(user);
      db.channels.unshift(channel);
      writeDb(db);
      const token = createSession(user.id);
      sendJson(res, 201, {
        viewer: { id: user.id, name: user.name, handle: user.handle, avatar: user.avatar, channelId: user.channelId }
      }, { 'Set-Cookie': sessionCookie(token) });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      destroySession(req);
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie() });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/videos') {
      const search = (parsedUrl.searchParams.get('search') || '').trim().toLowerCase();
      const category = parsedUrl.searchParams.get('category') || 'All';
      const videos = db.videos
        .filter((video) => {
          const matchesCategory = category === 'All' || video.category === category;
          const channel = db.channels.find((item) => item.id === video.channelId);
          const haystack = [video.title, video.description, video.category, channel ? channel.name : ''].join(' ').toLowerCase();
          return matchesCategory && (search.length === 0 || haystack.includes(search));
        })
        .sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))
        .map((video) => enrichVideo(video, db, viewer));
      sendJson(res, 200, { videos });
      return;
    }

    if (req.method === 'GET' && pathParts[0] === 'api' && pathParts[1] === 'videos' && pathParts.length === 3) {
      const video = db.videos.find((item) => item.id === pathParts[2]);
      if (!video) {
        sendNotFound(res);
        return;
      }
      sendJson(res, 200, { video: enrichVideo(video, db, viewer) });
      return;
    }

    if (req.method === 'POST' && pathParts[0] === 'api' && pathParts[1] === 'videos' && pathParts[3] === 'view') {
      const video = db.videos.find((item) => item.id === pathParts[2]);
      if (!video) {
        sendNotFound(res);
        return;
      }
      video.views += 1;
      writeDb(db);
      sendJson(res, 200, { views: video.views, viewsLabel: formatCount(video.views) + ' views' });
      return;
    }

    if (req.method === 'POST' && pathParts[0] === 'api' && pathParts[1] === 'videos' && pathParts[3] === 'like') {
      if (!requireAuth(res, viewer)) {
        return;
      }
      const video = db.videos.find((item) => item.id === pathParts[2]);
      const user = db.users.find((item) => item.id === viewer.id);
      if (!video || !user) {
        sendNotFound(res);
        return;
      }

      const alreadyLiked = user.likedVideoIds.includes(video.id);
      user.likedVideoIds = alreadyLiked ? user.likedVideoIds.filter((id) => id !== video.id) : user.likedVideoIds.concat(video.id);
      video.likes += alreadyLiked ? -1 : 1;
      if (video.likes < 0) {
        video.likes = 0;
      }
      writeDb(db);
      sendJson(res, 200, {
        likes: video.likes,
        likesLabel: formatCount(video.likes),
        viewerLiked: !alreadyLiked
      });
      return;
    }

    if (req.method === 'POST' && pathParts[0] === 'api' && pathParts[1] === 'videos' && pathParts[3] === 'comments') {
      if (!requireAuth(res, viewer)) {
        return;
      }
      const video = db.videos.find((item) => item.id === pathParts[2]);
      if (!video) {
        sendNotFound(res);
        return;
      }
      const body = await parseJsonBody(req);
      const content = String(body.content || '').trim();
      if (!content) {
        sendJson(res, 400, { error: 'Comment content is required' });
        return;
      }
      const comment = {
        id: 'com-' + Date.now(),
        videoId: video.id,
        authorId: viewer.id,
        author: viewer.name,
        avatar: viewer.avatar,
        content,
        createdAt: new Date().toISOString()
      };
      db.comments.unshift(comment);
      writeDb(db);
      sendJson(res, 201, { comment });
      return;
    }

    if (req.method === 'POST' && pathParts[0] === 'api' && pathParts[1] === 'channels' && pathParts[3] === 'subscribe') {
      if (!requireAuth(res, viewer)) {
        return;
      }
      const channel = db.channels.find((item) => item.id === pathParts[2]);
      const user = db.users.find((item) => item.id === viewer.id);
      if (!channel || !user) {
        sendNotFound(res);
        return;
      }
      const subscribed = user.subscriptions.includes(channel.id);
      user.subscriptions = subscribed ? user.subscriptions.filter((id) => id !== channel.id) : user.subscriptions.concat(channel.id);
      channel.subscribers += subscribed ? -1 : 1;
      if (channel.subscribers < 0) {
        channel.subscribers = 0;
      }
      writeDb(db);
      sendJson(res, 200, {
        channel: enrichChannel(channel, user),
        subscribed: !subscribed
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/videos/upload') {
      if (!requireAuth(res, viewer)) {
        return;
      }
      const user = db.users.find((item) => item.id === viewer.id);
      if (!user) {
        sendJson(res, 401, { error: 'Viewer not found' });
        return;
      }
      const payload = await parseMultipartBody(req);
      const fields = payload.fields;
      const files = payload.files;
      const sourceType = String(fields.sourceType || 'embed').trim();
      const title = String(fields.title || '').trim();
      const description = String(fields.description || '').trim();
      const category = String(fields.category || '').trim();
      const duration = String(fields.duration || '').trim();
      const youtubeId = String(fields.youtubeId || '').trim();
      const thumbnailGradient = String(fields.thumbnailGradient || '').trim();
      if (!title || !description || !category || !duration) {
        sendJson(res, 400, { error: 'Title, description, category, and duration are required.' });
        return;
      }

      let videoPath = '';
      let thumbnailPath = '';
      if (files.thumbnailFile) {
        thumbnailPath = persistUpload(files.thumbnailFile, THUMB_UPLOADS, 'thumb');
      }

      if (sourceType === 'upload') {
        if (!files.videoFile) {
          sendJson(res, 400, { error: 'A video file is required for local uploads.' });
          return;
        }
        videoPath = persistUpload(files.videoFile, VIDEO_UPLOADS, 'video');
      }

      if (sourceType === 'embed' && !youtubeId) {
        sendJson(res, 400, { error: 'A YouTube video ID is required for embedded uploads.' });
        return;
      }

      const video = {
        id: 'vid-' + Date.now(),
        type: sourceType,
        youtubeId: sourceType === 'embed' ? youtubeId : '',
        videoPath,
        thumbnailPath,
        title,
        description,
        category,
        channelId: user.channelId,
        views: 0,
        likes: 0,
        uploadedAt: new Date().toISOString(),
        duration,
        thumbnailGradient: thumbnailGradient || 'linear-gradient(135deg, #111827 0%, #7c3aed 50%, #f97316 100%)',
        featured: false
      };
      db.videos.unshift(video);
      if (db.playlists[0]) {
        db.playlists[0].videoIds.unshift(video.id);
      }
      writeDb(db);
      sendJson(res, 201, { video: enrichVideo(video, db, user) });
      return;
    }

    if (req.method === 'GET' && (pathname === '/' || pathname.startsWith('/watch/') || pathname === '/index.html' || pathname === '/styles.css' || pathname === '/script.js' || pathname.startsWith('/uploads/'))) {
      serveFile(pathname, res);
      return;
    }

    sendText(res, 404, 'Not found');
  } catch (error) {
    sendJson(res, 500, { error: error.message || 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log('StreamSphere running on http://localhost:' + PORT);
});
