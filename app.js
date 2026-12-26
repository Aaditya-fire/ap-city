const SUPABASE_URL = 'https://byvukdedxqjggmiwytbn.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_rX9zX5FtAy741G422pDVOA_fRIuJ9ge';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// UI elements
const authModal = document.getElementById('auth-modal');
const authOpenBtn = document.getElementById('auth-open-btn');
const authCloseBtn = document.getElementById('auth-close-btn');
const logoutBtn = document.getElementById('logout-btn');
const adminBtn = document.getElementById('admin-panel-btn');
const adminWindow = document.getElementById('admin-window');
const closeAdminBtn = document.getElementById('close-admin-btn');
const userBadge = document.getElementById('user-badge');
const authMsg = document.getElementById('auth-msg');

// Modal controls
authOpenBtn.onclick = () => authModal.classList.remove('hidden');
authCloseBtn.onclick = () => authModal.classList.add('hidden');
adminBtn.onclick = () => adminWindow.classList.toggle('hidden');
closeAdminBtn.onclick = () => adminWindow.classList.add('hidden');

// Browser URL bar
document.getElementById('browser-form').onsubmit = (e) => {
  e.preventDefault();
  let url = document.getElementById('url-input').value.trim();
  if (!url) return;
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  document.getElementById('browser-frame').src = url;
  document.getElementById('open-tab-link').href = url;
};

// Sign Up
document.getElementById('signup-submit').onclick = async () => {
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  const { error } = await supabaseClient.auth.signUp({ email, password });
  authMsg.textContent = error ? error.message : 'Account created! You can now log in.';
};

// Log In
document.getElementById('login-submit').onclick = async () => {
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    authMsg.textContent = error.message;
  } else {
    authModal.classList.add('hidden');
    authMsg.textContent = '';
    refreshSessionUI();
  }
};

// Log Out
logoutBtn.onclick = async () => {
  await supabaseClient.auth.signOut();
  refreshSessionUI();
};

// Check logged-in user & admin role
async function refreshSessionUI() {
  const { data: { user } } = await supabaseClient.auth.getUser();

  if (!user) {
    userBadge.textContent = 'Not logged in';
    authOpenBtn.classList.remove('hidden');
    logoutBtn.classList.add('hidden');
    adminBtn.classList.add('hidden');
    adminWindow.classList.add('hidden');
    return;
  }

  userBadge.textContent = user.email;
  authOpenBtn.classList.add('hidden');
  logoutBtn.classList.remove('hidden');

  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role === 'admin') {
    adminBtn.classList.remove('hidden');
  } else {
    adminBtn.classList.add('hidden');
    adminWindow.classList.add('hidden');
  }
}

refreshSessionUI();
