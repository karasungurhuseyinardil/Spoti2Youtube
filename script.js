document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const btnSpotify = document.getElementById('btn-spotify');
    const btnYoutube = document.getElementById('btn-youtube');
    const btnDisconnectSpotify = document.getElementById('btn-disconnect-spotify');
    const btnDisconnectYoutube = document.getElementById('btn-disconnect-youtube');

    const loginSection = document.getElementById('login-section');
    const playlistSection = document.getElementById('playlist-section');
    const playlistGrid = document.getElementById('playlist-grid');
    const playlistHeader = document.getElementById('playlist-header');

    const actionBar = document.getElementById('action-bar');
    const selectedCountSpan = document.getElementById('selected-count');
    const btnTransfer = document.getElementById('btn-transfer');

    const modeSpotiYt = document.getElementById('mode-spoti-yt');
    const modeYtSpoti = document.getElementById('mode-yt-spoti');

    // State
    let spotifyToken = null;
    let youtubeToken = null;
    let selectedPlaylists = new Set();
    let currentMode = 'spotify-to-youtube'; // 'spotify-to-youtube' or 'youtube-to-spotify'

    // Check URL params for tokens
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has('spotify_access_token')) {
        spotifyToken = urlParams.get('spotify_access_token');
        localStorage.setItem('spotify_token', spotifyToken);
        window.history.replaceState({}, document.title, "/");
    }

    if (urlParams.has('youtube_access_token')) {
        youtubeToken = urlParams.get('youtube_access_token');
        localStorage.setItem('youtube_token', youtubeToken);
        window.history.replaceState({}, document.title, "/");
    }

    // Check LocalStorage
    spotifyToken = spotifyToken || localStorage.getItem('spotify_token');
    youtubeToken = youtubeToken || localStorage.getItem('youtube_token');

    // Initial UI Update
    updateUI();


    // Mode Toggles
    modeSpotiYt.addEventListener('click', () => {
        setMode('spotify-to-youtube');
    });

    modeYtSpoti.addEventListener('click', () => {
        setMode('youtube-to-spotify');
    });

    // Login Buttons
    btnSpotify.addEventListener('click', () => {
        if (spotifyToken) return;
        window.location.href = 'http://127.0.0.1:8888/login/spotify';
    });

    btnYoutube.addEventListener('click', () => {
        if (currentMode === 'spotify-to-youtube' && !spotifyToken) return; // Enforce order
        if (youtubeToken) return;
        window.location.href = 'http://127.0.0.1:8888/login/youtube';
    });

    // Disconnect Buttons
    btnDisconnectSpotify.addEventListener('click', () => {
        spotifyToken = null;
        localStorage.removeItem('spotify_token');
        updateUI();
    });

    btnDisconnectYoutube.addEventListener('click', () => {
        youtubeToken = null;
        localStorage.removeItem('youtube_token');
        updateUI();
    });

    // Transfer Button
    btnTransfer.addEventListener('click', handleTransfer);

    // --- Functions ---

    function setMode(mode) {
        currentMode = mode;

        // Update Toggle UI
        if (mode === 'spotify-to-youtube') {
            modeSpotiYt.classList.add('active');
            modeYtSpoti.classList.remove('active');
            playlistHeader.textContent = 'Select Spotify Playlists to Transfer';
            btnTransfer.textContent = 'Transfer to YouTube';
            btnTransfer.style.backgroundColor = 'var(--color-youtube)';
        } else {
            modeYtSpoti.classList.add('active');
            modeSpotiYt.classList.remove('active');
            playlistHeader.textContent = 'Select YouTube Playlists to Transfer';
            btnTransfer.textContent = 'Transfer to Spotify';
            btnTransfer.style.backgroundColor = 'var(--color-spotify)';
        }

        // Reset Selection
        selectedPlaylists.clear();
        updateActionBar();

        // Refresh UI/Playlists
        updateUI();
    }

    function updateUI() {
        // Update Spotify Button State
        if (spotifyToken) {
            btnSpotify.innerHTML = '<i class="fa-solid fa-check"></i> Connected';
            btnSpotify.classList.add('connected');
            btnSpotify.disabled = true;
            btnDisconnectSpotify.classList.remove('hidden');
        } else {
            btnSpotify.innerHTML = 'Login with Spotify';
            btnSpotify.classList.remove('connected');
            btnSpotify.disabled = false;
            btnDisconnectSpotify.classList.add('hidden');
        }

        // Update YouTube Button State
        if (youtubeToken) {
            btnYoutube.innerHTML = '<i class="fa-solid fa-check"></i> Connected';
            btnYoutube.classList.add('connected');
            btnYoutube.disabled = true;
            btnDisconnectYoutube.classList.remove('hidden');
        } else {
            btnYoutube.innerHTML = 'Login with YouTube';
            btnYoutube.classList.remove('connected');
            // Disable YouTube login if Spotify not connected in default mode (optional flow enforcement)
            // But for flexibility, let's allow login anytime, just block transfer if both not connected
            btnYoutube.disabled = false;
            btnDisconnectYoutube.classList.add('hidden');
        }

        // Fetch and Show Playlists if Source is Connected
        if (currentMode === 'spotify-to-youtube' && spotifyToken) {
            fetchPlaylists('spotify');
            playlistSection.classList.remove('hidden');
        } else if (currentMode === 'youtube-to-spotify' && youtubeToken) {
            fetchPlaylists('youtube');
            playlistSection.classList.remove('hidden');
        } else {
            playlistSection.classList.add('hidden');
            playlistGrid.innerHTML = '';
        }
    }

    async function fetchPlaylists(source) {
        let url = '';
        let token = '';

        if (source === 'spotify') {
            url = `http://127.0.0.1:8888/api/spotify/playlists?access_token=${spotifyToken}`;
            token = spotifyToken;
        } else {
            url = `http://127.0.0.1:8888/api/youtube/playlists?access_token=${youtubeToken}`;
            token = youtubeToken;
        }

        try {
            const response = await fetch(url);
            const data = await response.json();

            if (data.items) {
                renderPlaylists(data.items, source);
            }
        } catch (error) {
            console.error(`Error fetching ${source} playlists:`, error);
            alert(`Failed to load ${source} playlists. Token might be expired.`);
            if (source === 'spotify') {
                localStorage.removeItem('spotify_token');
                spotifyToken = null;
            } else {
                localStorage.removeItem('youtube_token');
                youtubeToken = null;
            }
            updateUI();
        }
    }

    function renderPlaylists(playlists, source) {
        playlistGrid.innerHTML = '';

        if (playlists.length === 0) {
            playlistGrid.innerHTML = '<div class="no-playlists">No playlists found.</div>';
            return;
        }

        playlists.forEach(playlist => {
            let image = 'https://via.placeholder.com/150';
            let name = '';
            let trackCount = 0;
            let id = playlist.id;
            let externalUrl = '';

            if (source === 'spotify') {
                image = playlist.images && playlist.images.length > 0 ? playlist.images[0].url : image;
                name = playlist.name;
                trackCount = playlist.tracks.total;
                externalUrl = playlist.external_urls.spotify;
            } else {
                // YouTube Playlist Object Structure
                image = playlist.snippet.thumbnails && playlist.snippet.thumbnails.medium ? playlist.snippet.thumbnails.medium.url : image;
                name = playlist.snippet.title;
                trackCount = playlist.contentDetails.itemCount;
                externalUrl = `https://www.youtube.com/playlist?list=${id}`;
            }

            const item = document.createElement('div');
            item.className = 'playlist-item';
            item.dataset.id = id;

            item.innerHTML = `
                <div class="checkbox-wrapper">
                    <i class="fa-solid fa-check check-icon"></i>
                </div>
                <img src="${image}" alt="${name}" class="playlist-thumb">
                <div class="playlist-info">
                    <div class="playlist-title">
                        ${name}
                        <a href="${externalUrl}" target="_blank" class="playlist-link" title="Open in ${source === 'spotify' ? 'Spotify' : 'YouTube'}">
                            <i class="fa-solid fa-arrow-up-right-from-square"></i>
                        </a>
                    </div>
                    <div class="playlist-meta">${trackCount} tracks</div>
                </div>
            `;

            // Prevent link click from triggering selection
            const link = item.querySelector('.playlist-link');
            if (link) {
                link.addEventListener('click', (e) => e.stopPropagation());
            }

            item.addEventListener('click', () => toggleSelection(item, id));
            playlistGrid.appendChild(item);
        });
    }

    function toggleSelection(element, id) {
        if (selectedPlaylists.has(id)) {
            selectedPlaylists.delete(id);
            element.classList.remove('selected');
        } else {
            selectedPlaylists.add(id);
            element.classList.add('selected');
        }
        updateActionBar();
    }

    function updateActionBar() {
        const count = selectedPlaylists.size;
        selectedCountSpan.textContent = `${count} playlist${count !== 1 ? 's' : ''} selected`;

        if (count > 0) {
            actionBar.classList.remove('hidden');
        } else {
            actionBar.classList.add('hidden');
        }
    }

    async function handleTransfer() {
        if (!spotifyToken || !youtubeToken) {
            alert('Please connect both Spotify and YouTube accounts to transfer.');
            return;
        }

        const count = selectedPlaylists.size;
        if (count === 0) return;

        // Get Privacy Setting
        const privacySetting = document.querySelector('input[name="privacy"]:checked').value;

        const originalText = btnTransfer.textContent;
        btnTransfer.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Transferring...';
        btnTransfer.disabled = true;

        let successCount = 0;
        const total = selectedPlaylists.size;

        // Determine Endpoint
        const endpoint = currentMode === 'spotify-to-youtube'
            ? 'http://127.0.0.1:8888/api/transfer'
            : 'http://127.0.0.1:8888/api/transfer/youtube-to-spotify';

        for (const playlistId of selectedPlaylists) {
            try {
                const response = await fetch(endpoint, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        spotify_token: spotifyToken,
                        youtube_token: youtubeToken,
                        playlist_id: playlistId,
                        privacy: privacySetting
                    })
                });

                const result = await response.json();
                if (result.success) {
                    successCount++;
                }
            } catch (error) {
                console.error(`Failed to transfer playlist ${playlistId}:`, error);
            }
        }

        btnTransfer.innerHTML = originalText;
        btnTransfer.disabled = false;

        if (successCount > 0) {
            const dest = currentMode === 'spotify-to-youtube' ? 'YouTube' : 'Spotify';
            alert(`Successfully transferred ${successCount}/${total} playlists to ${dest}! Check your Library.`);
            // Reset selection
            selectedPlaylists.clear();
            document.querySelectorAll('.playlist-item').forEach(el => el.classList.remove('selected'));
            updateActionBar();
        } else {
            alert('Transfer failed. Please check console for details.');
        }
    }
});
