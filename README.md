# Private XHTTP Relay for Render

This is a minimal Render Web Service that forwards requests from a Render URL to your own Xray XHTTP backend.

## Required Render environment variables

- `TARGET_ORIGIN`: your backend Xray origin, for example `https://xray.example.com:2096`
- `RELAY_PATH`: the same XHTTP path configured in Xray, for example `/my-private-path`

## Render settings

- Service type: Web Service
- Runtime: Docker
- Start command: use Dockerfile default
- Health check path: `/`

## Client idea

Use your Render service hostname as the address/SNI endpoint, and keep the XHTTP path the same as `RELAY_PATH`.
