
const chatForm = document.getElementById("chatForm");
const promptInput = document.getElementById("promptInput");
const sendButton = document.getElementById("sendButton");
const messagesElement = document.getElementById("messages");
const welcome = document.getElementById("welcome");

let history = [];
let codeForEditing = "";
let editingMode = false;

function addText(parent, text) {
    const paragraph = document.createElement("div");
    paragraph.textContent = text;
    parent.appendChild(paragraph);
}

function addCodeCard(parent, code, language) {
    const card = document.createElement("div");
    card.className = "code-card";

    const header = document.createElement("div");
    header.className = "code-header";

    const languageLabel = document.createElement("span");
    languageLabel.textContent = language || "code";

    const actions = document.createElement("div");
    actions.className = "code-actions";

    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.textContent = "Copy";

    copyButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(code);
            copyButton.textContent = "Copied!";
            setTimeout(() => copyButton.textContent = "Copy", 1500);
        } catch {
            copyButton.textContent = "Copy failed";
        }
    });

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "Edit";

    editButton.addEventListener("click", () => {
        codeForEditing = code;
        editingMode = true;
        promptInput.value = "Please improve or fix this code.";
        promptInput.focus();
    });

    actions.append(copyButton, editButton);
    header.append(languageLabel, actions);

    const pre = document.createElement("pre");
    const codeElement = document.createElement("code");
    codeElement.textContent = code;
    pre.appendChild(codeElement);

    card.append(header, pre);
    parent.appendChild(card);
}

function renderAssistantMessage(text) {
    const message = document.createElement("article");
    message.className = "message assistant";

    const codePattern = /```([a-zA-Z0-9_-]*)\s*\n([\s\S]*?)```/g;
    let lastIndex = 0;
    let match;

    while ((match = codePattern.exec(text)) !== null) {
        const before = text.slice(lastIndex, match.index).trim();

        if (before) addText(message, before);

        addCodeCard(message, match[2].replace(/\n$/, ""), match[1]);
        lastIndex = codePattern.lastIndex;
    }

    const remaining = text.slice(lastIndex).trim();
    if (remaining) addText(message, remaining);

    if (!text.trim()) addText(message, "The AI returned an empty response.");

    messagesElement.appendChild(message);
}

function addUserMessage(text) {
    const message = document.createElement("div");
    message.className = "message user";
    message.textContent = text;
    messagesElement.appendChild(message);
}

function scrollToBottom() {
    window.scrollTo({
        top: document.body.scrollHeight,
        behavior: "smooth"
    });
}

async function sendMessage(text) {
    const messageText = text.trim();
    if (!messageText || sendButton.disabled) return;

    welcome.hidden = true;
    addUserMessage(messageText);

    let contentForAI = messageText;

    if (editingMode && codeForEditing) {
        contentForAI +=
            "\n\nPlease edit this code:\n```javascript\n" +
            codeForEditing +
            "\n```";

        editingMode = false;
        codeForEditing = "";
    }

    history.push({
        role: "user",
        content: contentForAI
    });

    const loading = document.createElement("div");
    loading.className = "message assistant typing";
    loading.textContent = "SPACE STUDIO AI is thinking...";
    messagesElement.appendChild(loading);

    sendButton.disabled = true;
    sendButton.textContent = "...";

    try {
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                messages: history.slice(-12)
            })
        });

        const responseText = await response.text();

let data;

try {
    data = JSON.parse(responseText);
} catch {
    throw new Error(
        `Server returned non-JSON (HTTP ${response.status}): ` +
        responseText.slice(0, 500)
    );
}

        if (!response.ok) {
            throw new Error(data.error || "The server returned an error.");
        }

        const answer = data.answer || "No answer received.";

        history.push({
            role: "assistant",
            content: answer
        });

        loading.remove();
        renderAssistantMessage(answer);
    } catch (error) {
        loading.remove();

        const errorMessage = document.createElement("div");
        errorMessage.className = "message assistant";
        errorMessage.textContent =
            "Error: " + error.message +
            "\nCheck the server settings and try again.";

        messagesElement.appendChild(errorMessage);

        history.pop();
    } finally {
        sendButton.disabled = false;
        sendButton.textContent = "Send ↑";
        scrollToBottom();
    }
}

chatForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const text = promptInput.value.trim();
    if (!text) return;

    promptInput.value = "";
    sendMessage(text);
});

promptInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        chatForm.requestSubmit();
    }
});

document.querySelectorAll(".suggestion").forEach((button) => {
    button.addEventListener("click", () => {
        promptInput.value = button.dataset.prompt;
        chatForm.requestSubmit();
    });
});
