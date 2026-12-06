 const STORAGE_KEY = "eightHorseManMealTracker";

// Firebase project configuration

// Firebase project configuration
const firebaseConfig = {
    apiKey: "AIzaSyC3hjTwRjBRLstnsyk84vMpAvlwIdO0YEE",
    authDomain: "eight-horse-men-meal-tracker.firebaseapp.com",
    databaseURL: "https://eight-horse-men-meal-tracker-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "eight-horse-men-meal-tracker",
    storageBucket: "eight-horse-men-meal-tracker.firebasestorage.app",
    messagingSenderId: "723052179273",
    appId: "1:723052179273:web:196341c92e86ee1f767498",
    measurementId: "G-B2XQELMP1Q"
};


if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const database = firebase.database();
const sharedDataRef = database.ref("mealTrackerData");
let currentUser = null;
let remoteReady = false;

const monthPicker = document.getElementById("monthPicker");
const loginScreen = document.getElementById("loginScreen");
const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");
const loginButton = document.getElementById("loginButton");
const appRoot = document.getElementById("appRoot");
const syncStatus = document.getElementById("syncStatus");

function setSyncStatus(message) {
    if (syncStatus) syncStatus.textContent = message;
}


// ============================================
// DATA STORAGE
// ============================================

function loadData() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);

        if (saved) {
            const data = JSON.parse(saved);

            if (
                data &&
                Array.isArray(data.people) &&
                data.records &&
                typeof data.records === "object"
            ) {
                return {
                    people: data.people,
                    records: data.records,
                    monthlyCosts: data.monthlyCosts || {},
                    complaints: data.complaints || [],
                    needs: data.needs || []
                };
            }
        }
    } catch (error) {
        console.error("Could not load saved data:", error);
    }

    return {
        people: [
            { id: "person1", name: "Redwan" },
            { id: "person2", name: "Rahim" },
            { id: "person3", name: "Karim" }
        ],
        records: {},
        monthlyCosts: {},
        complaints: [],
        needs: []
    };
}

let appData = loadData();

function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));

    if (currentUser && remoteReady) {
        setSyncStatus("Saving...");
        sharedDataRef.set(appData)
            .then(() => setSyncStatus("Synced"))
            .catch(error => {
                console.error("Firebase save failed:", error);
                setSyncStatus("Sync failed - check connection");
            });
    }
}


// ============================================
// GENERAL FUNCTIONS
// ============================================

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

function money(value) {
    return "৳" + Number(value || 0).toFixed(2);
}

function getCurrentMonth() {
    const now = new Date();

    return (
        now.getFullYear() +
        "-" +
        String(now.getMonth() + 1).padStart(2, "0")
    );
}

function getSelectedMonth() {
    const [year, month] = monthPicker.value.split("-").map(Number);

    return { year, month };
}

function getDaysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
}

function getRecordKey(personId, day, slot) {
    return `${monthPicker.value}_${personId}_${day}_${slot}`;
}

function getMonthlyCostData() {
    const month = monthPicker.value;

    if (!appData.monthlyCosts[month]) {
        appData.monthlyCosts[month] = {};
    }

    return appData.monthlyCosts[month];
}

function getPersonMonthlyCost(personId) {
    const costs = getMonthlyCostData();

    return Number(costs[personId] || 0);
}


// ============================================
// MEAL CALCULATIONS
// ============================================

function calculatePersonMeals(personId) {
    const { year, month } = getSelectedMonth();

    const days = getDaysInMonth(year, month);

    let total = 0;

    for (let day = 1; day <= days; day++) {
        const lunchKey = getRecordKey(personId, day, "lunch");
        const dinnerKey = getRecordKey(personId, day, "dinner");

        total += Number(appData.records[lunchKey] || 0);
        total += Number(appData.records[dinnerKey] || 0);
    }

    return total;
}

function calculateAllMeals() {
    return appData.people.reduce((total, person) => {
        return total + calculatePersonMeals(person.id);
    }, 0);
}

function calculateTotalCost() {
    return appData.people.reduce((total, person) => {
        return total + getPersonMonthlyCost(person.id);
    }, 0);
}

function calculateMealRate() {
    const totalMeals = calculateAllMeals();

    if (totalMeals === 0) return 0;

    return calculateTotalCost() / totalMeals;
}

function calculatePersonMealCost(personId) {
    return calculatePersonMeals(personId) * calculateMealRate();
}


// ============================================
// PEOPLE MANAGEMENT
// ============================================

function renderPeople() {
    const peopleList = document.getElementById("peopleList");

    peopleList.innerHTML = "";

    appData.people.forEach(person => {
        const item = document.createElement("div");

        item.className = "person-item";

        item.innerHTML = `
            <span class="person-name">${escapeHTML(person.name)}</span>

            <div class="person-actions">
                <button class="small-btn" data-action="edit">Edit</button>
                <button class="small-btn delete" data-action="delete">Delete</button>
            </div>
        `;

        item.querySelector('[data-action="edit"]').addEventListener("click", () => {
            const newName = prompt("Enter new member name:", person.name);

            if (newName && newName.trim()) {
                person.name = newName.trim();

                saveData();
                renderWebsite();
            }
        });

        item.querySelector('[data-action="delete"]').addEventListener("click", () => {
            if (!confirm(`Delete ${person.name}? Their meal and monthly cost records will also be deleted.`)) {
                return;
            }

            appData.people = appData.people.filter(p => p.id !== person.id);

            Object.keys(appData.records).forEach(key => {
                if (key.includes(`_${person.id}_`)) {
                    delete appData.records[key];
                }
            });

            Object.values(appData.monthlyCosts).forEach(costs => {
                delete costs[person.id];
            });

            appData.needs.forEach(need => {
                delete need.contributions[person.id];
            });

            saveData();
            renderWebsite();
        });

        peopleList.appendChild(item);
    });
}

document.getElementById("addPersonBtn").addEventListener("click", () => {
    const name = prompt("Enter new member's name:");

    if (!name || !name.trim()) return;

    appData.people.push({
        id: "person_" + Date.now(),
        name: name.trim()
    });

    saveData();
    renderWebsite();
});


// ============================================
// MEAL TABLE
// ============================================

function renderTable() {
    const tableHead = document.getElementById("tableHead");
    const tableBody = document.getElementById("tableBody");

    tableHead.innerHTML = "";
    tableBody.innerHTML = "";

    const { year, month } = getSelectedMonth();
    const days = getDaysInMonth(year, month);

    const firstHeader = document.createElement("tr");

    const nameHeader = document.createElement("th");
    nameHeader.textContent = "Member";
    nameHeader.rowSpan = 2;
    firstHeader.appendChild(nameHeader);

    for (let day = 1; day <= days; day++) {
        const th = document.createElement("th");
        th.textContent = day;
        th.colSpan = 2;

        if (
            year === new Date().getFullYear() &&
            month === new Date().getMonth() + 1 &&
            day === new Date().getDate()
        ) {
            th.classList.add("today");
        }

        firstHeader.appendChild(th);
    }

    const totalHeader = document.createElement("th");
    totalHeader.textContent = "Total";
    totalHeader.rowSpan = 2;
    firstHeader.appendChild(totalHeader);

    tableHead.appendChild(firstHeader);

    const secondHeader = document.createElement("tr");

    for (let day = 1; day <= days; day++) {
        const lunch = document.createElement("th");
        lunch.textContent = "L";

        const dinner = document.createElement("th");
        dinner.textContent = "D";

        secondHeader.appendChild(lunch);
        secondHeader.appendChild(dinner);
    }

    tableHead.appendChild(secondHeader);


    appData.people.forEach(person => {
        const row = document.createElement("tr");

        const nameCell = document.createElement("td");
        nameCell.textContent = person.name;
        nameCell.style.fontWeight = "700";
        row.appendChild(nameCell);

        let personTotal = 0;

        for (let day = 1; day <= days; day++) {
            ["lunch", "dinner"].forEach(slot => {
                const key = getRecordKey(person.id, day, slot);

                const value = appData.records[key];

                const quantity = Number(value || 0);

                personTotal += quantity;

                const cell = document.createElement("td");
                cell.className = "meal-cell";

                const button = document.createElement("button");

                   button.className = "meal-btn";

                if (value === undefined || value === "") {
                    button.textContent = "–";
                } else if (quantity === 0) {
                    button.textContent = "×";
                    button.classList.add("missed");
                } else {
                    button.textContent = quantity;
                    button.classList.add("eaten");
                }

                button.title = "Click to update meal quantity";

                button.addEventListener("click", () => {
                    const currentValue =
                        appData.records[key] === undefined
                            ? ""
                            : appData.records[key];

                    const newValue = prompt(
                        `Enter ${slot} quantity for ${person.name} on day ${day}.\nLeave blank to clear. Enter 0 for no meal.`,
                        currentValue
                    );

                    if (newValue === null) return;

                    if (newValue.trim() === "") {
                        delete appData.records[key];
                    } else {
                        const number = Number(newValue);

                        if (
                            !Number.isSafeInteger(number) ||
                            number < 0
                        ) {
                            alert("Please enter a valid whole number (0 or greater).");
                            return;
                        }

                        appData.records[key] = number;
                    }

                    saveData();
                    renderWebsite();
                });

                cell.appendChild(button);
                row.appendChild(cell);
            });
        }

        const totalCell = document.createElement("td");
        totalCell.textContent = personTotal;
        totalCell.style.fontWeight = "800";

        row.appendChild(totalCell);

        tableBody.appendChild(row);
    });
}


// ============================================
// TOTAL COST SECTION
// ============================================

function renderCostSection() {
    const body = document.getElementById("costTableBody");

    body.innerHTML = "";

    appData.people.forEach(person => {
        const meals = calculatePersonMeals(person.id);
        const cost = getPersonMonthlyCost(person.id);
        const mealCost = calculatePersonMealCost(person.id);

        const row = document.createElement("tr");

        row.innerHTML = `
            <td><strong>${escapeHTML(person.name)}</strong></td>

            <td>
                <input
                    class="cost-input"
                    type="number"
                    min="0"
                    step="0.01"
                    value="${cost}"
                    aria-label="Monthly cost for ${escapeHTML(person.name)}"
                >
            </td>

            <td>${meals}</td>

            <td><strong>${money(mealCost)}</strong></td>
        `;

        const input = row.querySelector("input");

        input.addEventListener("change", () => {
            const value = Number(input.value);

            if (
                input.value.trim() === "" ||
                !Number.isFinite(value) ||
                value < 0
            ) {
                alert("Please enter a valid cost.");
                renderWebsite();
                return;
            }

            getMonthlyCostData()[person.id] = value;

            saveData();
            renderWebsite();
        });

        body.appendChild(row);
    });

    document.getElementById("totalExpense").textContent =
        money(calculateTotalCost());

    document.getElementById("costTotalMeals").textContent =
        calculateAllMeals();
}


// ============================================
// MEAL RATE SECTION
// ============================================

function renderRateSection() {
    const body = document.getElementById("rateTableBody");

    body.innerHTML = "";

    const rate = calculateMealRate();

    document.getElementById("mainMealRate").textContent = money(rate);

    appData.people.forEach(person => {
        const meals = calculatePersonMeals(person.id);
        const cost = calculatePersonMealCost(person.id);

        const row = document.createElement("tr");

        row.innerHTML = `
            <td><strong>${escapeHTML(person.name)}</strong></td>
            <td>${meals}</td>
            <td>${money(rate)}</td>
            <td><strong>${money(cost)}</strong></td>
        `;

        body.appendChild(row);
    });
}


// ============================================
// DASHBOARD STATISTICS
// ============================================

function updateStatistics() {
    const { year, month } = getSelectedMonth();

    const days = getDaysInMonth(year, month);

    let lunchTotal = 0;
    let dinnerTotal = 0;

    appData.people.forEach(person => {
        for (let day = 1; day <= days; day++) {
            const lunchKey = getRecordKey(person.id, day, "lunch");
            const dinnerKey = getRecordKey(person.id, day, "dinner");

            lunchTotal += Number(appData.records[lunchKey] || 0);
            dinnerTotal += Number(appData.records[dinnerKey] || 0);
        }
    });

    document.getElementById("peopleCount").textContent =
        appData.people.length;

    document.getElementById("mealCount").textContent =
        lunchTotal + dinnerTotal;

    document.getElementById("lunchCount").textContent =
        lunchTotal;

    document.getElementById("dinnerCount").textContent =
        dinnerTotal;
}


// ============================================
// COMPLAINTS, PROBLEMS AND OPINIONS
// ============================================

function renderComplaintPeople() {
    const select = document.getElementById("complaintPerson");

    const oldValue = select.value;

    select.innerHTML = "";

    appData.people.forEach(person => {
        const option = document.createElement("option");

        option.value = person.id;
        option.textContent = person.name;

        select.appendChild(option);
    });

    if (appData.people.some(p => p.id === oldValue)) {
        select.value = oldValue;
    }
}

function renderComplaints() {
    const list = document.getElementById("complaintList");

    list.innerHTML = "";

    if (appData.complaints.length === 0) {
        list.innerHTML = '<p class="empty-message">No messages yet. Be the first to share something.</p>';
        return;
    }

    [...appData.complaints].reverse().forEach(complaint => {
        const person = appData.people.find(
            p => p.id === complaint.personId
        );

        const author = person ? person.name : "Former Member";

        const card = document.createElement("div");
        card.className = "entry-card";

        card.innerHTML = `
            <div class="entry-top">
                <div>
                    <div class="entry-author">${escapeHTML(author)}</div>
                    <div class="entry-date">${escapeHTML(complaint.date)}</div>
                </div>

                <span class="category-tag">${escapeHTML(complaint.type)}</span>
            </div>

            <p class="entry-message">${escapeHTML(complaint.message)}</p>

            <div class="entry-actions">
                <button class="small-btn" data-action="edit">Edit</button>
                <button class="small-btn delete" data-action="delete">Delete</button>
            </div>
        `;

        card.querySelector('[data-action="edit"]').addEventListener("click", () => {
            const newMessage = prompt("Update your message:", complaint.message);

            if (newMessage === null || !newMessage.trim()) return;

            complaint.message = newMessage.trim();

            saveData();
            renderComplaints();
        });

        card.querySelector('[data-action="delete"]').addEventListener("click", () => {
            if (!confirm("Delete this message?")) return;

            appData.complaints = appData.complaints.filter(
                c => c.id !== complaint.id
            );

            saveData();
            renderComplaints();
        });

        list.appendChild(card);
    });
}

document.getElementById("complaintForm").addEventListener("submit", event => {
    event.preventDefault();

    if (appData.people.length === 0) {
        alert("Add a member first.");
        return;
    }

    const personId = document.getElementById("complaintPerson").value;
    const type = document.getElementById("complaintType").value;
    const message = document.getElementById("complaintText").value.trim();

    if (!message) return;

    appData.complaints.push({
        id: "complaint_" + Date.now(),
        personId,
        type,
        message,
        date: new Date().toLocaleString()
    });

    saveData();

    document.getElementById("complaintText").value = "";

    renderComplaints();
});


// ============================================
// HOUSEHOLD NEEDS
// ============================================

document.getElementById("needForm").addEventListener("submit", event => {
    event.preventDefault();

    const name = document.getElementById("needName").value.trim();
    const cost = Number(document.getElementById("needCost").value);

    if (!name || !Number.isFinite(cost) || cost < 0) {
        alert("Enter a valid product name and cost.");
        return;
    }

    appData.needs.push({
        id: "need_" + Date.now(),
        name,
        cost,
        contributions: {}
    });

    saveData();

    document.getElementById("needName").value = "";
    document.getElementById("needCost").value = "";

    renderNeeds();
});

function renderNeeds() {
    const list = document.getElementById("needsList");

    list.innerHTML = "";

    let allCosts = 0;
    let allPaid = 0;

    appData.needs.forEach(need => {
        allCosts += Number(need.cost || 0);

        const contributions = need.contributions || {};

        const paid = Object.values(contributions).reduce(
            (sum, value) => sum + Number(value || 0),
            0
        );

        allPaid += paid;

        const remaining = Number(need.cost || 0) - paid;

        const perPersonShare = appData.people.length > 0
            ? Number(need.cost || 0) / appData.people.length
            : 0;

        const card = document.createElement("div");

        card.className = "need-card";

        card.innerHTML = `
            <div class="need-header">
                <div>
                    <h3>${escapeHTML(need.name)}</h3>
                    <p>Household product / item</p>
                </div>

                <div class="entry-actions">
                    <button class="small-btn" data-action="edit">Edit</button>
                    <button class="small-btn delete" data-action="delete">Delete</button>
                </div>
            </div>

            <div class="need-numbers">
                <span>Total Cost: <strong>${money(need.cost)}</strong></span>
                <span>Paid: <strong>${money(paid)}</strong></span>
                <span>Remaining: <strong>${money(remaining)}</strong></span>
                <span>Equal Share / Person: <strong>${money(perPersonShare)}</strong></span>
            </div>

            <p class="need-status ${remaining > 0 ? "pending" : ""}">
                ${remaining <= 0 ? "Fully covered" : "Contribution pending"}
            </p>

            <div class="contribution-list"></div>
        `;

        card.querySelector('[data-action="edit"]').addEventListener("click", () => {
            const newName = prompt("Update product name:", need.name);

            if (newName === null || !newName.trim()) return;

            const newCostText = prompt("Update total cost:", need.cost);

            if (newCostText === null) return;

            const newCost = Number(newCostText);

            if (!Number.isFinite(newCost) || newCost < 0) {
                alert("Please enter a valid cost.");
                return;
            }

            need.name = newName.trim();
            need.cost = newCost;

            saveData();
            renderNeeds();
        });

        card.querySelector('[data-action="delete"]').addEventListener("click", () => {
            if (!confirm(`Delete ${need.name} and its contributions?`)) return;

            appData.needs = appData.needs.filter(
                item => item.id !== need.id
            );

            saveData();
            renderNeeds();
        });

        const contributionList = card.querySelector(".contribution-list");

        appData.people.forEach(person => {
            const personPaid = Number(contributions[person.id] || 0);

            const contributionRow = document.createElement("div");

            contributionRow.className = "contribution-row";

            contributionRow.innerHTML = `
                <div>
                    <span>${escapeHTML(person.name)}</span><br>
                    <small>Contributed: ${money(personPaid)}</small>
                </div>

                <div class="contribution-actions">
                    <input
                        class="contribution-input"
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Amount (৳)"
                        aria-label="Contribution from ${escapeHTML(person.name)}"
                    >

                    <button class="small-btn" data-action="add">Add</button>
                    <button class="small-btn" data-action="update">Set</button>
                </div>
            `;

            const input = contributionRow.querySelector("input");

            contributionRow.querySelector('[data-action="add"]').addEventListener("click", () => {
                const amount = Number(input.value);

                if (input.value.trim() === "" || !Number.isFinite(amount) || amount < 0) {
                    alert("Enter a valid contribution amount.");
                    return;
                }

                need.contributions[person.id] =
                    Number(need.contributions[person.id] || 0) + amount;

                saveData();
                renderNeeds();
            });

            contributionRow.querySelector('[data-action="update"]').addEventListener("click", () => {
                const amount = Number(input.value);

                if (input.value.trim() === "" || !Number.isFinite(amount) || amount < 0) {
                    alert("Enter a valid contribution amount.");
                    return;
                }

                need.contributions[person.id] = amount;

                saveData();
                renderNeeds();
            });

            contributionList.appendChild(contributionRow);
        });

        list.appendChild(card);
    });

    if (appData.needs.length === 0) {
        list.innerHTML = '<p class="empty-message">No household needs added yet.</p>';
    }

    document.getElementById("needsTotalCost").textContent =
        money(allCosts);

    document.getElementById("needsTotalPaid").textContent =
        money(allPaid);
}


// ============================================
// MONTH SELECTOR
// ============================================

monthPicker.value = getCurrentMonth();

monthPicker.addEventListener("change", () => {
    if (!monthPicker.value) {
        monthPicker.value = getCurrentMonth();
    }

    renderWebsite();
});


// ============================================
// RENDER EVERYTHING
// ============================================

function renderWebsite() {
    renderPeople();
    renderTable();
    updateStatistics();

    renderCostSection();
    renderRateSection();

    renderComplaintPeople();
    renderComplaints();

    renderNeeds();
}

// ============================================
// FIREBASE LOGIN AND SHARED DATABASE
// ============================================

loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    loginError.textContent = "";
    loginButton.disabled = true;
    loginButton.textContent = "Signing in...";

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    try {
        await auth.signInWithEmailAndPassword(email, password);
    } catch (error) {
        console.error("Login failed:", error);
        loginError.textContent = getLoginErrorMessage(error);
    } finally {
        loginButton.disabled = false;
        loginButton.textContent = "Sign In";
    }
});

function getLoginErrorMessage(error) {
    if (error.code === "auth/invalid-credential" ||
        error.code === "auth/wrong-password" ||
        error.code === "auth/user-not-found") {
        return "Incorrect email or password. Please check and try again.";
    }
    if (error.code === "auth/unauthorized-domain") {
        return "This website domain is not authorized in Firebase Authentication settings.";
    }
    if (error.code === "auth/too-many-requests") {
        return "Too many attempts. Please wait and try again.";
    }
    return error.message || "Unable to sign in. Please try again.";
}

document.getElementById("logoutButton").addEventListener("click", () => {
    auth.signOut();
});

auth.onAuthStateChanged(async user => {
    currentUser = user;
    remoteReady = false;

    if (!user) {
        remoteReady = false;
        sharedDataRef.off("value");
        appRoot.style.display = "none";
        loginScreen.style.display = "flex";
        setSyncStatus("Signed out");
        return;
    }

    loginScreen.style.display = "none";
    appRoot.style.display = "block";
    setSyncStatus("Loading shared data...");

    try {
        const snapshot = await sharedDataRef.once("value");
        const remoteData = snapshot.val();

        if (remoteData && Array.isArray(remoteData.people) &&
            remoteData.records && typeof remoteData.records === "object") {
            appData = {
                people: remoteData.people,
                records: remoteData.records,
                monthlyCosts: remoteData.monthlyCosts || {},
                complaints: remoteData.complaints || [],
                needs: remoteData.needs || []
            };
        } else {
            // First login: keep this browser's existing data and upload it.
            appData = loadData();
            await sharedDataRef.set(appData);
        }

        localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
        remoteReady = true;
        renderWebsite();

        // Update this page whenever another signed-in device changes the data.
        sharedDataRef.on("value", liveSnapshot => {
            const latest = liveSnapshot.val();

            if (!remoteReady || !latest || !Array.isArray(latest.people)) {
                return;
            }

            appData = {
                people: latest.people,
                records: latest.records || {},
                monthlyCosts: latest.monthlyCosts || {},
                complaints: latest.complaints || [],
                needs: latest.needs || []
            };

            localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
            renderWebsite();
            setSyncStatus("Synced");
        }, error => {
            console.error("Firebase live sync failed:", error);
            setSyncStatus("Live sync failed");
        });

        setSyncStatus("Synced");
    } catch (error) {
        console.error("Could not load shared Firebase data:", error);
        setSyncStatus("Database connection failed");
        alert("Could not load shared data. Check your Firebase database rules and internet connection.");
    }
});

// =============================================
// END OF MEAL TRACKER JAVASCRIPT
// =============================================
