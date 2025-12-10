# Spoti2Youtube

A web application to transfer your playlists between Spotify and YouTube seamlessly.

## Features

- **Transfer from Spotify to YouTube**: Select your Spotify playlists and convert them to YouTube playlists.
- **Transfer from YouTube to Spotify**: Take your YouTube playlists and recreate them on Spotify.
- **Privacy Control**: Choose between Public or Private for your transferred playlists.
- **Responsive UI**: A modern, dark-themed interface that works on desktop and mobile.

## Prerequisites

- [Node.js](https://nodejs.org/) (v16 or higher)
- Spotify Developer Account
- Google Cloud Platform Account (for YouTube Data API)

## Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/yourusername/Spoti2Youtube.git
   cd Spoti2Youtube
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

## Configuration

1. Create a `.env` file in the root directory.
2. Add the following environment variables with your API keys:

   ```env
   # Spotify API Configuration
   SPOTIFY_CLIENT_ID=your_spotify_client_id
   SPOTIFY_CLIENT_SECRET=your_spotify_client_secret

   # YouTube API Configuration
   YOUTUBE_CLIENT_ID=your_youtube_client_id
   YOUTUBE_CLIENT_SECRET=your_youtube_client_secret
   ```

   > **Note:** Do not share your `.env` file or commit it to GitHub. It is included in `.gitignore` by default.

### Getting API Keys

- **Spotify**: Go to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), create an app, and add `http://127.0.0.1:8888/callback` to the Redirect URIs.
- **YouTube**: Go to the [Google Cloud Console](https://console.cloud.google.com/), create a project, enable the **YouTube Data API v3**, and create OAuth 2.0 credentials. Add `http://127.0.0.1:8888/callback/google` to the Authorized redirect URIs.

## Running the Application

1. Start the server:
   ```bash
   npm start
   ```

2. Open your browser and navigate to:
   ```
   http://127.0.0.1:8888
   ```

