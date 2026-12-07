(function () {
  'use strict';

  const SUPABASE_MODULE_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
  const BUCKET = 'portfolio-media';

  let client = null;
  let clientPromise = null;

  function config() {
    return window.PortfolioContent.loadConfig();
  }

  function isConfigured() {
    const current = config();
    return current.provider === 'supabase'
      && /^https?:\/\//i.test(String(current.projectUrl || '').trim())
      && /^(sb_publishable_|eyJ)/i.test(String(current.anonKey || '').trim());
  }

  function invalidate() {
    client = null;
    clientPromise = null;
  }

  function saveConfig(value) {
    window.PortfolioContent.saveConfig(value);
    invalidate();
  }

  async function getClient() {
    if (client) return client;
    if (!isConfigured()) throw new Error('Supabase is not configured. Add the project URL and publishable/anon key first.');
    if (clientPromise) return clientPromise;

    clientPromise = (async function () {
      const current = config();
      const module = await import(SUPABASE_MODULE_URL);
      client = module.createClient(String(current.projectUrl).trim(), String(current.anonKey).trim(), {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
      return client;
    })();

    try {
      return await clientPromise;
    } catch (error) {
      clientPromise = null;
      throw error;
    }
  }

  async function loadContent() {
    const supabase = await getClient();
    const result = await supabase
      .from('portfolio_content')
      .select('data')
      .eq('id', 1)
      .maybeSingle();
    if (result.error) throw result.error;
    return result.data && result.data.data ? result.data.data : null;
  }

  async function saveContent(data) {
    const supabase = await getClient();
    const result = await supabase
      .from('portfolio_content')
      .upsert({ id: 1, data: data, updated_at: new Date().toISOString() }, { onConflict: 'id' });
    if (result.error) throw result.error;
    return true;
  }

  async function getSession() {
    const supabase = await getClient();
    const result = await supabase.auth.getSession();
    return result.data && result.data.session ? result.data.session : null;
  }

  async function signIn(email, password) {
    const supabase = await getClient();
    const result = await supabase.auth.signInWithPassword({ email: email, password: password });
    if (result.error) throw result.error;
    return result.data;
  }

  async function signOut() {
    const supabase = await getClient();
    const result = await supabase.auth.signOut();
    if (result.error) throw result.error;
    return true;
  }

  async function requestPasswordReset(email) {
    const supabase = await getClient();
    const redirectTo = new URL('admin.html', window.location.href).href;
    const result = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectTo });
    if (result.error) throw result.error;
    return true;
  }

  async function updatePassword(password) {
    const supabase = await getClient();
    const result = await supabase.auth.updateUser({ password: password });
    if (result.error) throw result.error;
    return result.data;
  }

  async function verifyRecoveryToken(tokenHash) {
    const supabase = await getClient();
    const result = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash });
    if (result.error) throw result.error;
    return result.data;
  }

  async function onAuthStateChange(callback) {
    const supabase = await getClient();
    const result = supabase.auth.onAuthStateChange((event, session) => callback(event, session));
    return result.data.subscription;
  }

  async function isAdmin() {
    const supabase = await getClient();
    const result = await supabase.rpc('is_admin');
    if (result.error) return false;
    return !!result.data;
  }

  async function currentEmail() {
    const supabase = await getClient();
    const result = await supabase.auth.getUser();
    return result.data && result.data.user ? result.data.user.email : '';
  }

  function safeName(name) {
    return String(name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
  }

  async function uploadFile(file) {
    const supabase = await getClient();
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeName(file.name)}`;
    const upload = await supabase.storage.from(BUCKET).upload(path, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: false,
    });
    if (upload.error) throw upload.error;

    const publicUrl = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    const meta = {
      name: file.name,
      type: file.type || 'application/octet-stream',
      size: file.size,
      url: publicUrl,
      path: path,
    };
    const inserted = await supabase.from('portfolio_media').insert(meta).select().single();
    if (inserted.error) {
      await supabase.storage.from(BUCKET).remove([path]);
      throw inserted.error;
    }
    return inserted.data;
  }

  async function listMedia() {
    const supabase = await getClient();
    const result = await supabase.from('portfolio_media').select('*').order('created_at', { ascending: false });
    if (result.error) throw result.error;
    return result.data || [];
  }

  async function deleteMedia(item) {
    const supabase = await getClient();
    if (item.path) {
      const removed = await supabase.storage.from(BUCKET).remove([item.path]);
      if (removed.error) throw removed.error;
    }
    const deleted = await supabase.from('portfolio_media').delete().eq('id', item.id);
    if (deleted.error) throw deleted.error;
    return true;
  }

  async function testConnection() {
    const supabase = await getClient();
    const result = await supabase.from('portfolio_content').select('id').eq('id', 1).maybeSingle();
    if (result.error) throw result.error;
    const session = await getSession();
    const allowed = session ? await isAdmin() : false;
    return {
      ok: true,
      signedIn: !!session,
      admin: allowed,
      email: session ? await currentEmail() : '',
    };
  }

  window.PortfolioBackend = {
    BUCKET: BUCKET,
    config: config,
    isConfigured: isConfigured,
    invalidate: invalidate,
    saveConfig: saveConfig,
    getClient: getClient,
    loadContent: loadContent,
    saveContent: saveContent,
    getSession: getSession,
    signIn: signIn,
    signOut: signOut,
    requestPasswordReset: requestPasswordReset,
    updatePassword: updatePassword,
    verifyRecoveryToken: verifyRecoveryToken,
    onAuthStateChange: onAuthStateChange,
    isAdmin: isAdmin,
    currentEmail: currentEmail,
    uploadFile: uploadFile,
    listMedia: listMedia,
    deleteMedia: deleteMedia,
    testConnection: testConnection,
  };
})();
