const express = require('express');
const http = require('http');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const axios = require('axios');
const querystring = require('querystring');
require('dotenv').config();

const app = express();
const PORT = 8888;
const HOST = '127.0.0.1';

// Middleware
app.use(cors({ origin: true, credentials: true }));
app.use(cookieParser());
app.use(express.json());
app.use(express.static(path.join(__dirname, '.')));

// --- Helper Functions ---
const generateRandomString = (length) => {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < length; i++) {
        text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
};

// --- Spotify Routes ---
const stateKey = 'spotify_auth_state';

app.get('/login/spotify', (req, res) => {
    const state = generateRandomString(16);
    res.cookie(stateKey, state);

    const scope = 'user-read-private user-read-email playlist-read-private playlist-read-collaborative playlist-modify-public playlist-modify-private';
    const redirectUri = `http://${HOST}:${PORT}/callback`;

    const authUrl = 'https://accounts.spotify.com/authorize?' +
        querystring.stringify({
            response_type: 'code',
            client_id: process.env.SPOTIFY_CLIENT_ID ? process.env.SPOTIFY_CLIENT_ID.trim() : '',
            scope: scope,
            redirect_uri: redirectUri,
            state: state
        });



    res.redirect(authUrl);
});

app.get('/callback', async (req, res) => {
    const code = req.query.code || null;
    const state = req.query.state || null;
    const storedState = req.cookies ? req.cookies[stateKey] : null;

    if (state === null || state !== storedState) {
        res.redirect('/#' + querystring.stringify({ error: 'state_mismatch' }));
    } else {
        res.clearCookie(stateKey);
        try {
            const redirectUri = `http://${HOST}:${PORT}/callback`;

            const response = await axios.post('https://accounts.spotify.com/api/token',
                querystring.stringify({
                    code: code,
                    redirect_uri: redirectUri,
                    grant_type: 'authorization_code'
                }), {
                headers: {
                    'Authorization': 'Basic ' + (Buffer.from(process.env.SPOTIFY_CLIENT_ID.trim() + ':' + process.env.SPOTIFY_CLIENT_SECRET.trim()).toString('base64')),
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            });

            const access_token = response.data.access_token;
            const refresh_token = response.data.refresh_token;

            res.redirect(`/?spotify_access_token=${access_token}&spotify_refresh_token=${refresh_token}`);
        } catch (error) {
            console.error('Spotify Token Error:', error.response ? error.response.data : error.message);
            res.redirect('/#' + querystring.stringify({ error: 'invalid_token' }));
        }
    }
});

// --- YouTube Routes ---
app.get('/login/youtube', (req, res) => {
    const oauth2Endpoint = 'https://accounts.google.com/o/oauth2/v2/auth';
    const scopes = [
        'https://www.googleapis.com/auth/youtube',
        'https://www.googleapis.com/auth/youtube.force-ssl'
    ];

    const params = {
        client_id: process.env.YOUTUBE_CLIENT_ID,
        redirect_uri: `http://${HOST}:${PORT}/callback/google`,
        response_type: 'code',
        scope: scopes.join(' '),
        access_type: 'offline',
        prompt: 'consent'
    };

    res.redirect(`${oauth2Endpoint}?${querystring.stringify(params)}`);
});

app.get('/callback/google', async (req, res) => {
    const code = req.query.code;

    try {
        const response = await axios.post('https://oauth2.googleapis.com/token', {
            code: code,
            client_id: process.env.YOUTUBE_CLIENT_ID,
            client_secret: process.env.YOUTUBE_CLIENT_SECRET,
            redirect_uri: `http://${HOST}:${PORT}/callback/google`,
            grant_type: 'authorization_code'
        });

        const access_token = response.data.access_token;
        res.redirect(`/?youtube_access_token=${access_token}`);
    } catch (error) {
        console.error('YouTube Token Error:', error.response ? error.response.data : error.message);
        res.redirect('/?error=youtube_auth_failed');
    }
});

// --- API Proxy Routes ---

app.get('/api/spotify/playlists', async (req, res) => {
    const { access_token } = req.query;
    if (!access_token) return res.status(401).json({ error: 'No access token' });

    try {
        const response = await axios.get('https://api.spotify.com/v1/me/playlists', {
            headers: { 'Authorization': `Bearer ${access_token}` }
        });
        res.json(response.data);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/youtube/playlists', async (req, res) => {
    const { access_token } = req.query;
    if (!access_token) return res.status(401).json({ error: 'No access token' });

    try {
        const response = await axios.get('https://www.googleapis.com/youtube/v3/playlists', {
            params: {
                part: 'snippet,contentDetails',
                mine: true,
                maxResults: 50
            },
            headers: { 'Authorization': `Bearer ${access_token}` }
        });
        res.json(response.data);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// --- Transfer Logic ---

// Spotify -> YouTube
app.post('/api/transfer', async (req, res) => {
    const { spotify_token, youtube_token, playlist_id, privacy = 'private' } = req.body;

    if (!spotify_token || !youtube_token || !playlist_id) {
        return res.status(400).json({ error: 'Missing tokens or playlist ID' });
    }

    try {
        // 1. Get Spotify Playlist Details
        const playlistResp = await axios.get(`https://api.spotify.com/v1/playlists/${playlist_id}`, {
            headers: { 'Authorization': `Bearer ${spotify_token}` }
        });
        const playlistName = playlistResp.data.name;
        console.log(`Transferring Spotify -> YouTube: ${playlistName} (${privacy})`);

        // 2. Get Spotify Tracks
        const tracksResp = await axios.get(`https://api.spotify.com/v1/playlists/${playlist_id}/tracks?limit=50`, {
            headers: { 'Authorization': `Bearer ${spotify_token}` }
        });

        const tracks = tracksResp.data.items.map(item => {
            if (!item.track) return null;
            return {
                name: item.track.name,
                artist: item.track.artists[0].name
            };
        }).filter(t => t !== null);

        // 3. Create YouTube Playlist
        const ytPlaylistResp = await axios.post('https://www.googleapis.com/youtube/v3/playlists?part=snippet,status', {
            snippet: {
                title: playlistName + ' (From Spotify)',
                description: 'Transferred via Spoti2Youtube'
            },
            status: {
                privacyStatus: privacy // 'private' or 'public'
            }
        }, {
            headers: { 'Authorization': `Bearer ${youtube_token}` }
        });

        const newPlaylistId = ytPlaylistResp.data.id;

        // 4. Search and Add Tracks
        let successCount = 0;

        for (const track of tracks) {
            try {
                const query = `${track.name} ${track.artist}`;
                const searchResp = await axios.get(`https://www.googleapis.com/youtube/v3/search`, {
                    params: {
                        part: 'snippet',
                        q: query,
                        type: 'video',
                        maxResults: 1
                    },
                    headers: { 'Authorization': `Bearer ${youtube_token}` }
                });

                if (searchResp.data.items.length > 0) {
                    const videoId = searchResp.data.items[0].id.videoId;
                    await axios.post('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet', {
                        snippet: {
                            playlistId: newPlaylistId,
                            resourceId: { kind: 'youtube#video', videoId: videoId }
                        }
                    }, {
                        headers: { 'Authorization': `Bearer ${youtube_token}` }
                    });
                    successCount++;
                }
            } catch (err) {
                console.error(`Failed to add ${track.name}:`, err.message);
            }
            await new Promise(resolve => setTimeout(resolve, 500));
        }

        res.json({ success: true, transferred: successCount, total: tracks.length, playlistId: newPlaylistId });

    } catch (error) {
        console.error('Transfer Error:', error.response ? error.response.data : error.message);
        res.status(500).json({ error: 'Transfer failed', details: error.message });
    }
});

// YouTube -> Spotify
app.post('/api/transfer/youtube-to-spotify', async (req, res) => {
    const { spotify_token, youtube_token, playlist_id, privacy = 'private' } = req.body;

    if (!spotify_token || !youtube_token || !playlist_id) {
        return res.status(400).json({ error: 'Missing tokens or playlist ID' });
    }

    try {
        // 1. Get YouTube Playlist Details
        const ytPlaylistResp = await axios.get('https://www.googleapis.com/youtube/v3/playlists', {
            params: { part: 'snippet', id: playlist_id },
            headers: { 'Authorization': `Bearer ${youtube_token}` }
        });
        const playlistName = ytPlaylistResp.data.items[0].snippet.title;
        console.log(`Transferring YouTube -> Spotify: ${playlistName} (${privacy})`);

        // 2. Get YouTube Playlist Items
        const ytItemsResp = await axios.get('https://www.googleapis.com/youtube/v3/playlistItems', {
            params: { part: 'snippet', playlistId: playlist_id, maxResults: 50 },
            headers: { 'Authorization': `Bearer ${youtube_token}` }
        });

        const tracks = ytItemsResp.data.items.map(item => item.snippet.title);

        // 3. Get Spotify User ID
        const userResp = await axios.get('https://api.spotify.com/v1/me', {
            headers: { 'Authorization': `Bearer ${spotify_token}` }
        });
        const userId = userResp.data.id;

        // 4. Create Spotify Playlist
        const spPlaylistResp = await axios.post(`https://api.spotify.com/v1/users/${userId}/playlists`, {
            name: playlistName + ' (From YouTube)',
            description: 'Transferred via Spoti2Youtube',
            public: privacy === 'public' // true for public, false for private
        }, {
            headers: { 'Authorization': `Bearer ${spotify_token}` }
        });
        const newPlaylistId = spPlaylistResp.data.id;

        // 5. Search and Add Tracks
        let successCount = 0;
        const urisToAdd = [];

        for (const trackName of tracks) {
            try {
                // Improved Cleaning Logic
                // Remove (Official Video), [Official Audio], (Lyrics), ft. Artist, etc.
                let cleanName = trackName
                    .replace(/(\(|\[)(Official|Video|Audio|Lyrics|Music Video|HD|4K).*?(\)|\])/gi, '') // Remove common tags
                    .replace(/ft\..*/i, '') // Remove ft. part
                    .replace(/feat\..*/i, '') // Remove feat. part
                    .replace(/\|.*/, '') // Remove pipe and everything after
                    .trim();

                // If name is too short after cleaning, revert to original (fallback)
                if (cleanName.length < 2) cleanName = trackName;

                console.log(`Searching Spotify for: "${cleanName}" (Original: "${trackName}")`);

                const searchResp = await axios.get('https://api.spotify.com/v1/search', {
                    params: { q: cleanName, type: 'track', limit: 1 },
                    headers: { 'Authorization': `Bearer ${spotify_token}` }
                });

                if (searchResp.data.tracks.items.length > 0) {
                    urisToAdd.push(searchResp.data.tracks.items[0].uri);
                    successCount++;
                } else {
                    console.log(`No match found for: "${cleanName}"`);
                }
            } catch (err) {
                console.error(`Failed to find ${trackName}:`, err.message);
            }
            // No delay needed for Spotify usually, but let's be safe
            await new Promise(resolve => setTimeout(resolve, 100));
        }

        // Add tracks in batches (Spotify limit is 100, we have max 50 here)
        if (urisToAdd.length > 0) {
            await axios.post(`https://api.spotify.com/v1/playlists/${newPlaylistId}/tracks`, {
                uris: urisToAdd
            }, {
                headers: { 'Authorization': `Bearer ${spotify_token}` }
            });
        }

        res.json({ success: true, transferred: successCount, total: tracks.length, playlistId: newPlaylistId });

    } catch (error) {
        console.error('Transfer Error:', error.response ? error.response.data : error.message);
        res.status(500).json({ error: 'Transfer failed', details: error.message });
    }
});

// Start Server
http.createServer(app).listen(PORT, HOST, () => {
    console.log(`Server running at http://${HOST}:${PORT}`);

});
