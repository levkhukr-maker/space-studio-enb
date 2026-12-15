
const heroContent = document.getElementById("heroContent");
const plusButton = document.getElementById("plusButton");
const dropdownMenu = document.getElementById("dropdownMenu");

window.addEventListener("load", () => {
    setTimeout(() => {
        heroContent.classList.add("visible");
    }, 150);
});

plusButton.addEventListener("click", () => {
    dropdownMenu.classList.toggle("open");
});

document.addEventListener("click", (event) => {
    if (!event.target.closest(".menu-wrapper")) {
        dropdownMenu.classList.remove("open");
    }
});

const createModal = document.getElementById("createModal");
const consoleModal = document.getElementById("consoleModal");

document.getElementById("createButton").addEventListener("click", () => {
    dropdownMenu.classList.remove("open");
    createModal.classList.add("open");
});

document.getElementById("consoleButton").addEventListener("click", () => {
    dropdownMenu.classList.remove("open");
    consoleModal.classList.add("open");
});

document.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => {
        document.getElementById(button.dataset.close).classList.remove("open");
    });
});

document.querySelectorAll(".modal").forEach((modal) => {
    modal.addEventListener("click", (event) => {
        if (event.target === modal) {
            modal.classList.remove("open");
        }
    });
});

document.getElementById("saveProject").addEventListener("click", () => {
    const name = document.getElementById("projectName").value.trim();
    const message = document.getElementById("projectMessage");

    if (!name) {
        message.textContent = "Enter a project name first.";
        return;
    }

    message.textContent = `Project "${name}" created in this demo.`;
});

const consoleInput = document.getElementById("consoleInput");
const consoleMessage = document.getElementById("consoleMessage");

document.getElementById("copyConsole").addEventListener("click", async () => {
    try {
        await navigator.clipboard.writeText(consoleInput.value);
        consoleMessage.textContent = "Code copied!";
    } catch {
        consoleMessage.textContent = "Could not copy. Select and copy the text manually.";
    }
});

document.getElementById("clearConsole").addEventListener("click", () => {
    consoleInput.value = "";
    consoleMessage.textContent = "Editor cleared.";
});
