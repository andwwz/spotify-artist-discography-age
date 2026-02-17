const crypto = require("crypto");

exports.handler = async function (event, context) {
  console.log("CLIENT ID:", process.env.SPOTIFY_CLIENT_ID);
  
  const state = crypto.randomBytes(16).toString("hex");

  const params = new URLSearchParams({
    response_type: "code",
    client_id: process.env.SPOTIFY_CLIENT_ID,
    scope: "user-top-read",
    redirect_uri: process.env.SPOTIFY_REDIRECT_URI,
    state,
  });
  const authUrl = `https://accounts.spotify.com/authorize?${params.toString()}`;
console.log("AUTH URL:", authUrl);

  return {
    statusCode: 302,
    headers: {
      Location: `https://accounts.spotify.com/authorize?${params.toString()}`,
    },
  };
};