/* Runs before the admin page draws: apply the saved light / dark mode and colour (no flash).
   Kept as a file so the security policy can block all inline scripts. */
try {
  var rcMode = localStorage.getItem('rc-admin-mode'), rcAccent = localStorage.getItem('rc-admin-accent');
  if (rcMode) document.documentElement.setAttribute('data-mode', rcMode);
  if (rcAccent) document.documentElement.setAttribute('data-accent', rcAccent);
} catch (e) { /* private mode */ }
