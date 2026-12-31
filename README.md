# SPACE STUDIO

Your self creative space.

SPACE STUDIO is a browser-based toolkit for Minefun.io creators.

## Tools

- **Building Editor** — imports Minecraft `.schem`, `.schematic` and `.litematic` files and converts supported blocks into Minefun.io Custom Mode JavaScript.
- **AI Assistant** — helps with Minefun scripting using the project's API reference.
- **Texture Pack Studio** — inspects local texture packs and generates a userscript.

## Building Editor

Open `building.html`, select a schematic file, set the target origin and convert it. Files are processed locally in the browser; they are not uploaded to a server.

The converter includes a small built-in Minefun block ID map. Add more numeric IDs through the Custom block ID mapping field. Unmapped blocks are skipped and listed in the result. Block orientation, block entities and container contents are not transferred.

## Deployment

The site is a static frontend hosted on Vercel. The AI Assistant uses the `/api/chat` serverless function and the `minefun-api.txt` reference file.
