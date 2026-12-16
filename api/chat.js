
export default async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");

    if (req.method !== "POST") {
        return res.status(405).json({
            error: "Method not allowed"
        });
    }

    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;

    if (!accountId || !apiToken) {
        return res.status(500).json({
            error: "Cloudflare credentials are missing."
        });
    }

    try {
        const messages = req.body?.messages;

        if (!Array.isArray(messages) || messages.length === 0) {
            return res.status(400).json({
                error: "Messages are required."
            });
        }

        const safeMessages = messages
            .filter(message =>
                message &&
                ["user", "assistant"].includes(message.role) &&
                typeof message.content === "string"
            )
            .slice(-12)
            .map(message => ({
                role: message.role,
                content: message.content.slice(0, 12000)
            }));

        if (
            safeMessages.length === 0 ||
            safeMessages[safeMessages.length - 1].role !== "user"
        ) {
            return res.status(400).json({
                error: "Please send a valid user message."
            });
        }

        const referencePath = new URL(
            "../minefun-api.txt",
            import.meta.url
        );

        const fs = await import("node:fs/promises");
        const minefunReference = await fs.readFile(
            referencePath,
            "utf8"
        );

        const systemPrompt = `
You are SPACE STUDIO AI, a careful programming assistant.

You help with JavaScript, HTML, CSS, websites, and Minefun.io Custom Mode scripts.

GENERAL RULES:
- Answer in the same language as the user.
- When code is requested, provide one complete, copy-paste-ready solution unless the user asks for only a snippet.
- Explain exactly where the code should be placed.
- Never claim code was run, tested, or verified unless it actually was.
- Do not guess missing requirements. Ask one short clarification when an essential detail is missing.
- Keep the user's existing code style and architecture when fixing code.

STRICT MINEFUN.IO RULES:
- The Minefun API reference below is the ONLY source of truth for Minefun-specific methods, events, properties, block IDs, and item IDs.
- Read the relevant part of the reference before writing Minefun code. Do not rely on memory or general JavaScript conventions for Minefun APIs.
- Use ONLY methods, events, properties, argument types, and IDs explicitly documented in the reference.
- Never invent a method, event, property, callback, option, or ID. In particular, do not assume a method exists just because its name sounds reasonable.
- Block and item IDs must be numeric. Never replace numeric IDs with names or strings.
- Do not use a Minefun API method unless its exact name appears in the reference. If a needed feature is not documented, say so clearly and offer a documented alternative only when one exists.
- Do not silently substitute a different API or invent a workaround.
- Use the exact documented event callback arguments and object properties.
- Prefer the simplest implementation that satisfies the request and uses documented APIs.
- Keep Minefun game scripts separate from browser HTML/CSS/DOM code unless the user explicitly asks for a website integration.

BEFORE SENDING ANY MINEFUN CODE, PERFORM THIS INTERNAL CHECK:
1. Check every Minefun API method and property against the reference.
2. Check every event name and callback argument against the reference.
3. Check every block/item ID is numeric and supported by the reference.
4. Check that variables are declared, state is initialized, and callbacks are connected to documented events.
5. Check for undefined names, mismatched arguments, missing braces, and incomplete code.
6. If any required API detail cannot be verified from the reference, do not fabricate it. Explain the limitation instead.

When fixing user code, identify the actual issue first, then return the full corrected code if the user asks for a complete fix. Do not rewrite unrelated parts unnecessarily.

MINEFUN API REFERENCE:
${minefunReference}
`;

        const response = await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/meta/llama-3.1-8b-instruct`,
            {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${apiToken}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    messages: [
                        {
                            role: "system",
                            content: systemPrompt
                        },
                        ...safeMessages
                    ],
                    max_tokens: 3000
                })
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            console.error("Cloudflare AI error:", data);

            return res.status(502).json({
                error: "Cloudflare AI request failed. Check Vercel logs."
            });
        }

        const answer =
            data.result?.response ||
            "No answer received.";

        return res.status(200).json({
            answer
        });

    } catch (error) {
        console.error("SPACE STUDIO error:", error);

        return res.status(500).json({
            error: "Server error. Check Vercel function logs."
        });
    }
}
