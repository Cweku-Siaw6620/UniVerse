
const companionHTML = `
    <div id="companion-container">
        <div id="speech-bubble"></div>
        <img id="companion" alt="UniVerse Companion">
        <div id="companion-sprite" aria-hidden="true"></div>
    </div>
`;
document.body.insertAdjacentHTML( "beforeend" , companionHTML);


const container = document.getElementById("companion-container");
const companion = document.getElementById("companion");
const bubble = document.getElementById("speech-bubble");
// NPC animation is managed by npcAnimations.js, loaded before this file.
const npcAnimator = window.NPCAnimations?.create({
    container,
    image: companion,
    sprite: document.getElementById("companion-sprite"),
    getCharacter: () => currentCompanion.name.toLowerCase(),
    getState: () => currentState
});

container.addEventListener("click", (event) => {
    if (event.target === companion || event.target.id === "companion-sprite") {
        openCompanionMenu();
    }
});

const companions = {
    kal,
    rei
};

function findCommand(userInput) { //finds the command based on user input
    const input = userInput.trim().toLowerCase();
    for (const command of Object.values(commandResponses)) {
        //limitation: only checks if the input includes the trigger, not exact match and some commands may be triggered by unrelated inputs. For example, "hello there" will trigger the hello command.
        if (
            command.triggers.some(trigger => {
            const escapedTrigger = trigger.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const regex = new RegExp(`\\b${escapedTrigger}\\b`, "i");
            return regex.test(input);
        })
        ) {
            return command;
        }
    }
    return null;
}

function handleCommand(userInput) {
    const command = findCommand(userInput);
    if (!command) {
        return false;
    }

    rememberInteraction(command.responseKey);

    // Get the current companion's personality
    const personality = personalities[currentCompanion.name.toLowerCase()];
    let response;
    // If this command has been migrated to the personality system
    if (command.responseKey && personality[command.responseKey]) {
        const responses = personality[command.responseKey];
        // Is this a staged response?
        if (isStagedResponse(responses)) {
            const stage = getInteractionStage(command.responseKey);
            const stageResponses = responses[stage];
            const randomIndex = Math.floor(Math.random() * stageResponses.length);
            response = stageResponses[randomIndex];
        }
        // Normal array response
        else {
            const randomIndex = Math.floor(Math.random() * responses.length);
            response = responses[randomIndex];
        }
    }
    else {
        response = command.response;
    }
    expressAndSpeak(
        command.emotion,
        response
    );
    return true;
}

//let currentCompanion = companions.kal;
const savedCompanion = localStorage.getItem("selectedCompanion");
let currentCompanion = savedCompanion && companions[savedCompanion]
    ? companions[savedCompanion]
    : companions.kal;

let currentState = "idle";
let currentRight = -200; //starting position
const targetRight = 20; //final destination
let lastIdleMessage = ""; //to avoid repeating the same idle message
let idleTimer = null; //timer for idle messages
let speechBubbleTimer = null; //timer for speech bubble
let expressionTimer = null; //timer for expression changes
let chatMode = false;

//detects the current page based on the data-page attribute in the body tag
function detectCurrentPage() {
    return document.body.dataset.page || "home";
}

const currentPage = detectCurrentPage();
//const greeting = currentCompanion.greetings[currentPage] || "Hello!";

//expression setting function
function setExpression(expression) {
    if (currentCompanion.images[expression]) {
        companion.src = currentCompanion.images[expression];
    } else {
        console.warn(
            `Expression "${expression}" not found for ${currentCompanion.name}. Using idle instead.`
        );
        companion.src = currentCompanion.images.idle;
    }
    npcAnimator?.expression(expression);
}

//function to express an emotion for a certain duration
function express(expression, duration = 3000) {
    clearTimeout(expressionTimer);
    setExpression(expression);
      // Keep the expression active during chat
    if (chatMode) {
        return;
    }
    expressionTimer = setTimeout(() => {
        setExpression("idle");
    }, duration);
}

//function to express an emotion and speak a message simultaneously
function expressAndSpeak(expression, message, duration = 3000) {
    express(expression, duration);
    speak(message);
}

//sets the state of what the agent is at the moment
function setState(state){
    currentState = state;
    npcAnimator?.state(state);
}

//generate random idle message from the list of messages
function getRandomIdleMessage() {
    const messages =
        currentCompanion.idleMessages[currentPage] || currentCompanion.idleMessages.default;
    let message;
    do {
        const randomIndex = Math.floor(Math.random() * messages.length);
        message = messages[randomIndex];
    } while (messages.length > 1 && message === lastIdleMessage);
    lastIdleMessage = message;
    return message;
}

function getRandomIdleDelay() {
    // Between 20 and 60 seconds
    return Math.floor(Math.random() * 40000) + 20000;

}

//waving image preloading
const companionImageCache = new Map();
let companionLoadGeneration = 0;
let waveTimer = null;

function loadCompanionImage(src) {
    if (!companionImageCache.has(src)) {
        const promise = new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error(`Failed to load companion image: ${src}`));
            image.src = src;
            if (image.complete && image.naturalWidth > 0) resolve(image);
        });
        companionImageCache.set(src, promise);
        promise.catch(() => companionImageCache.delete(src));
    }
    return companionImageCache.get(src);
}

async function prepareCompanionImages(character) {
    await Promise.all([
        loadCompanionImage(character.images.idle),
        loadCompanionImage(character.images.wave)
    ]);
}

function preloadRemainingExpressions(character) {
    const loadOthers = () => {
        Object.entries(character.images).forEach(([expression, src]) => {
            if (expression !== 'idle' && expression !== 'wave') {
                loadCompanionImage(src).catch(() => {});
            }
        });
    };
    if ('requestIdleCallback' in window) {
        requestIdleCallback(loadOthers);
    } else {
        setTimeout(loadOthers, 1000);
    }
}
let hasWaved = false;

function moveCompanion() {  //moving function
    if (currentRight < targetRight) {
        currentRight += 2;
        container.style.right = currentRight + "px";
        requestAnimationFrame(moveCompanion);
    }
    else if (!hasWaved) {
        hasWaved = true;
        wave();
    }
}

function wave() { //waving function

    if (currentState === "waving") {
        return;
    }
    setState("waving");
    setExpression("wave");
    const greeting =
        currentCompanion.greetings[currentPage] || `Hi! I'm ${currentCompanion.name}!`;
    speak(greeting);
    clearTimeout(waveTimer);
    waveTimer = setTimeout(() => {
        setState("idle");
        setExpression("idle");
    }, 2000);
}

function speak(message) { //speech bubble function
    clearTimeout(speechBubbleTimer);
    bubble.textContent = message;
    bubble.style.opacity = "1";
    bubble.style.visibility = "visible";
    bubble.style.transform = "translateY(0)";
    // Don't automatically close the bubble during chat
    if (chatMode) {
        return;
    }
    speechBubbleTimer = setTimeout(() => {
        bubble.style.opacity = "0";
        bubble.style.transform = "translateY(10px)";
        bubble.style.visibility = "hidden";
    }, 4000);
}

function startIdleConversation() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
        // Don't interrupt animations
        if (currentState === "idle" && !chatMode) {
            const message = getRandomIdleMessage();
            expressAndSpeak(
                message.emotion,
                message.text
            );
        }
        // Schedule the next conversation
        startIdleConversation();
    }, getRandomIdleDelay());

}

//function to switch between companions
async function switchCompanion(companionName) {
    if (!companions[companionName] || currentCompanion === companions[companionName]) return;
    const generation = ++companionLoadGeneration;
    clearTimeout(idleTimer);
    clearTimeout(expressionTimer);
    clearTimeout(speechBubbleTimer);
    clearTimeout(waveTimer);
    npcAnimator?.stop();
    currentCompanion = companions[companionName];
    localStorage.setItem("selectedCompanion", companionName);
    rememberCompanion(currentCompanion.name);
    incrementCompanionSwitches();
    container.setAttribute("data-companion", currentCompanion.name.toLowerCase());
    setState("loading");
    try {
        await prepareCompanionImages(currentCompanion);
    } catch (error) {
        console.warn("Companion preload failed; falling back to normal image loading.", error);
    }
    if (generation !== companionLoadGeneration) return;
    setState("idle");
    setExpression("idle");
    wave();
    startIdleConversation();
    preloadRemainingExpressions(currentCompanion);
    npcAnimator?.preload(currentCompanion.name.toLowerCase());
}

async function initializeCompanion() {
    const generation = ++companionLoadGeneration;
    container.setAttribute("data-companion", currentCompanion.name.toLowerCase());
    setState("loading");
    try {
        await prepareCompanionImages(currentCompanion);
    } catch (error) {
        console.warn("Companion preload failed; falling back to normal image loading.", error);
    }
    if (generation !== companionLoadGeneration) return;
    npcAnimator?.preload(currentCompanion.name.toLowerCase());
    setState("moving");
    setExpression("idle");
    moveCompanion();
    startIdleConversation();
    preloadRemainingExpressions(currentCompanion);
    npcAnimator?.preload(currentCompanion.name.toLowerCase());
}

initializeCompanion();
