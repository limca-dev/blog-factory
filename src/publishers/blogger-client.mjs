const TOKEN_URL = "https://oauth2.googleapis.com/token";
const BLOGGER_API_BASE = "https://www.googleapis.com/blogger/v3";

export class BloggerClient {
  constructor({ clientId, clientSecret, refreshToken }) {
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.refreshToken = refreshToken;
    this.accessToken = null;
    this.tokenExpiresAt = 0;
  }

  async getAccessToken() {
    if (this.accessToken && Date.now() < this.tokenExpiresAt - 60_000) {
      return this.accessToken;
    }
    if (!this.clientId || !this.clientSecret || !this.refreshToken) {
      throw new Error(
        "Missing Blogger OAuth2 credentials (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, BLOGGER_REFRESH_TOKEN). Run 'npm run auth' first."
      );
    }

    const body = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      refresh_token: this.refreshToken,
      grant_type: "refresh_token"
    });

    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });

    const data = await res.json();
    if (!res.ok || !data.access_token) {
      throw new Error(
        `Failed to refresh Blogger OAuth2 access token (${res.status}): ${JSON.stringify(data)}`
      );
    }

    this.accessToken = data.access_token;
    this.tokenExpiresAt = Date.now() + (Number(data.expires_in) || 3500) * 1000;
    return this.accessToken;
  }

  async request(endpoint, { method = "GET", body, retries = 3 } = {}) {
    for (let attempt = 1; attempt <= retries; attempt++) {
      const token = await this.getAccessToken();
      const res = await fetch(`${BLOGGER_API_BASE}${endpoint}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: body ? JSON.stringify(body) : undefined
      });

      const text = await res.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = { raw: text };
      }

      if (res.status === 429 && attempt < retries) {
        const waitSec = 65 * attempt;
        console.warn(`[Blogger] HTTP 429 rate limit on ${method} ${endpoint}. Waiting ${waitSec}s (attempt ${attempt}/${retries})...`);
        await new Promise((r) => setTimeout(r, waitSec * 1000));
        continue;
      }

      if (!res.ok) {
        throw new Error(`Blogger API ${method} ${endpoint} failed (${res.status}): ${JSON.stringify(json)}`);
      }
      return json;
    }
  }

  async listUserBlogs() {
    const data = await this.request("/users/self/blogs");
    return data?.items || [];
  }

  async listPosts(blogId, maxResults = 50) {
    const data = await this.request(
      `/blogs/${encodeURIComponent(blogId)}/posts?maxResults=${maxResults}&status=LIVE&fetchBodies=false`
    );
    return (data?.items || []).map((item) => ({
      id: item.id,
      title: item.title,
      url: item.url,
      labels: item.labels || [],
      published: item.published
    }));
  }

  async listPages(blogId) {
    const data = await this.request(
      `/blogs/${encodeURIComponent(blogId)}/pages?status=LIVE&fetchBodies=false`
    );
    return data?.items || [];
  }

  async createPost(blogId, { title, content, labels = [], isDraft = false }) {
    const query = isDraft ? "?isDraft=true" : "";
    return this.request(`/blogs/${encodeURIComponent(blogId)}/posts${query}`, {
      method: "POST",
      body: {
        kind: "blogger#post",
        title,
        content,
        labels
      }
    });
  }

  async patchPost(blogId, postId, { title, content, labels }) {
    const body = {};
    if (title !== undefined) body.title = title;
    if (content !== undefined) body.content = content;
    if (labels !== undefined) body.labels = labels;
    return this.request(
      `/blogs/${encodeURIComponent(blogId)}/posts/${encodeURIComponent(postId)}`,
      { method: "PATCH", body }
    );
  }

  async createPage(blogId, { title, content }) {
    return this.request(`/blogs/${encodeURIComponent(blogId)}/pages`, {
      method: "POST",
      body: {
        kind: "blogger#page",
        title,
        content
      }
    });
  }
}
