const express = require('express');
const cors = require('cors');
const fetch = (...args) => import('node-fetch').then(({default: f}) => f(...args));

const app = express();
app.use(cors());
app.use(express.json());

const {
  DISCORD_CLIENT_ID,
  DISCORD_CLIENT_SECRET,
  DISCORD_GUILD_ID,
  REDIRECT_URI,       // https://RAILWAY-URL.up.railway.app/auth/callback
  FRONTEND_URL,       // https://a közösségi weboldalad URL-je
  PORT = 3000
} = process.env;

// 1. Belépés indítása – ide irányítjuk a felhasználót
app.get('/auth/login', (req, res) => {
  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'identify guilds.members.read',
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});

// 2. Discord visszairányít ide a code-dal
app.get('/auth/callback', async (req, res) => {
  const { code } = req.query;
  if (!code) return res.redirect(`${FRONTEND_URL}?error=no_code`);

  try {
    // Token lekérés
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT_URI,
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) throw new Error('Token hiba');

    // Felhasználó adatai
    const userRes = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const user = await userRes.json();

    // Ellenőrzés: tag-e a szerveren?
    const memberRes = await fetch(`https://discord.com/api/users/@me/guilds/${DISCORD_GUILD_ID}/member`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (memberRes.status !== 200) {
      // Nem tagja a szervernek
      return res.redirect(`${FRONTEND_URL}?error=not_member`);
    }

    // Siker – átdobjuk a közösségi oldalra a felhasználói adatokkal
    const params = new URLSearchParams({
      username: user.username,
      avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png` : '',
      id: user.id,
    });
    res.redirect(`${FRONTEND_URL}?${params}`);

  } catch (err) {
    console.error('Auth hiba:', err.message);
    res.redirect(`${FRONTEND_URL}?error=auth_failed`);
  }
});

app.listen(PORT, () => console.log(`Discord OAuth2 API fut: http://localhost:${PORT}`));
