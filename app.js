
(() => {
  const $ = id => document.getElementById(id);
  const sections = ["home", "lobby", "game"];

  let client = null;
  let uid = null;
  let roomId = null;
  let roomCode = null;
  let currentRoom = null;
  let isHost = false;
  let refreshTimer = null;
  let myRole = null;
  let busy = false;

  function show(name) {
    sections.forEach(s =>
      $(s).classList.toggle("hidden", s !== name)
    );
  }

  function error(id, message) {
    $(id).textContent = message || "";
  }

  function cleanName() {
    return $("playerName").value.trim().slice(0, 18);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;",
      '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function addGameControls() {
    if (!$("gameControls")) {
      $("gamePlayers").insertAdjacentHTML(
        "beforebegin",
        '<div id="gameControls"></div>'
      );
    }
  }

  async function initialize() {
    try {
      if (!window.supabase || !window.SUPABASE_URL ||
          !window.SUPABASE_KEY) {
        throw new Error("Supabase sozlamalari topilmadi.");
      }

      client = window.supabase.createClient(
        window.SUPABASE_URL,
        window.SUPABASE_KEY
      );

      let result = await client.auth.getSession();

      if (!result.data.session) {
        result = await client.auth.signInAnonymously();
      }

      if (result.error) throw result.error;

      uid = result.data.user?.id ||
        (await client.auth.getUser()).data.user?.id;

      if (!uid) throw new Error("Foydalanuvchi aniqlanmadi.");

      const invited = new URLSearchParams(location.search)
        .get("room");

      if (invited) {
        $("roomCodeInput").value = invited.toUpperCase();
      }
    } catch (e) {
      error("homeError", "Ulanish xatosi: " + e.message);
    }
  }

  async function createRoom() {
    error("homeError", "");
    const name = cleanName();

    if (!name) {
      error("homeError", "Ismingizni kiriting.");
      return;
    }

    if (!client || !uid) {
      error("homeError", "Ulanish tayyor emas.");
      return;
    }

    try {
      const { data, error: err } = await client.rpc(
        "create_room",
        { p_name: name }
      );

      if (err) throw err;

      roomCode = data;
      await findRoom();
    } catch (e) {
      error("homeError", "Xona yaratilmadi: " + e.message);
    }
  }

  async function joinRoom() {
    error("homeError", "");
    const name = cleanName();
    const code = $("roomCodeInput").value.trim().toUpperCase();

    if (!name) {
      error("homeError", "Ismingizni kiriting.");
      return;
    }

    if (!/^[A-Z0-9]{6}$/.test(code)) {
      error("homeError", "6 belgili xona kodini kiriting.");
      return;
    }

    try {
      const { data, error: err } = await client.rpc(
        "join_room",
        { p_code: code, p_name: name }
      );

      if (err) throw err;

      roomId = data;
      roomCode = code;
      await refreshRoom();
    } catch (e) {
      error("homeError", "Xonaga kirilmadi: " + e.message);
    }
  }

  async function findRoom() {
    const { data, error: err } = await client
      .from("rooms")
      .select("id")
      .eq("code", roomCode)
      .single();

    if (err) throw err;

    roomId = data.id;
    await refreshRoom();
  }

  async function refreshRoom() {
    if (!client || !roomId || busy) return;

    try {
      const roomResult = await client
        .from("rooms")
        .select("*")
        .eq("id", roomId)
        .single();

      if (roomResult.error) throw roomResult.error;

      currentRoom = roomResult.data;
      roomCode = currentRoom.code;
      isHost = currentRoom.host_id === uid;

      const playerResult = await client
        .from("room_players")
        .select("user_id, player_name, is_alive")
        .eq("room_id", roomId);

      if (playerResult.error) throw playerResult.error;

      const players = playerResult.data || [];

      $("roomCode").textContent = roomCode;
      $("playerCount").textContent = players.length + "/12";

      $("playersList").innerHTML = players.map(p =>
        `<li>
          <span class="avatar">${escapeHtml(
            (p.player_name || "?")[0].toUpperCase()
          )}</span>
          ${escapeHtml(p.player_name)}
          ${p.user_id === currentRoom.host_id
            ? '<span class="host">BOSHLovchi</span>' : ""}
        </li>`
      ).join("");

      $("startGame").classList.toggle("hidden", !isHost);

      const inviteUrl =
        location.href.split("?")[0] + "?room=" + roomCode;

      $("qrcode").innerHTML = "";
      if (window.QRCode) {
        new QRCode($("qrcode"), {
          text: inviteUrl,
          width: 74,
          height: 74
        });
      }

      if (currentRoom.status === "started" ||
          currentRoom.status === "finished") {
        await showGame(players);
      } else {
        show("lobby");
        $("lobbyNote").textContent =
          "Kamida 4 o‘yinchi kerak. Xona egasi o‘yinni boshlaydi.";
      }
    } catch (e) {
      error("lobbyError", "Yangilashda xatolik: " + e.message);
    }
  }

  async function showGame(players) {
    show("game");
    addGameControls();

    const { data, error: err } = await client
      .from("private_roles")
      .select("role")
      .eq("room_id", roomId)
      .eq("user_id", uid)
      .maybeSingle();

    if (err) {
      $("myRole").textContent = "XATOLIK";
      $("roleDescription").textContent = err.message;
      return;
    }

    myRole = data?.role || null;

    $("myRole").textContent =
      myRole ? myRole.toUpperCase() : "ROL TOPILMADI";

    const descriptions = {
      Don: "Mafia jamoasining yetakchisi.",
      Mafia: "Mafia jamoasidasiz.",
      Komissar: "O‘yinchilarni tekshiring.",
      Doktor: "O‘yinchilarni himoya qiling.",
      "Tinch aholi": "Shubhali o‘yinchilarni muhokama qiling."
    };

    $("roleDescription").textContent =
      descriptions[myRole] || "";

    $("phasePill").textContent =
      currentRoom.status === "finished"
        ? "O‘YIN TUGADI"
        : currentRoom.phase === "night" ? "TUN" : "KUN";

    $("gameTitle").textContent =
      currentRoom.status === "finished"
        ? "G‘OLIB ANIQLANDI"
        : "Sizning rolingiz";

    $("gamePlayers").innerHTML = players.map(p =>
      `<li>
        <span class="avatar">${escapeHtml(
          (p.player_name || "?")[0].toUpperCase()
        )}</span>
        ${escapeHtml(p.player_name)}
        ${p.is_alive === false
          ? '<span class="host">O‘YINDAN CHIQDI</span>' : ""}
      </li>`
    ).join("");

    if (currentRoom.status === "finished") {
      $("roleDescription").textContent =
        currentRoom.winner === "mafia"
          ? "Mafia jamoasi g‘olib!"
          : "Tinch aholi g‘olib!";
      $("gameControls").innerHTML = "";
      return;
    }

    renderActions(players);
  }

  function renderActions(players) {
    const area = $("gameControls");
    const alive = players.filter(p => p.is_alive !== false);
    const targets = alive.filter(p => p.user_id !== uid);

    let action = null;
    let label = "";

    if (currentRoom.phase === "night") {
      if (myRole === "Don" || myRole === "Mafia") {
        action = "mafia";
        label = "Nishonni tanlash";
      } else if (myRole === "Komissar") {
        action = "investigate";
        label = "Tekshirish";
      } else if (myRole === "Doktor") {
        action = "protect";
        label = "Himoya qilish";
      }
    } else if (currentRoom.phase === "day") {
      action = "vote";
      label = "Ovoz berish";
    }

    let html = `<h3>${currentRoom.phase === "night"
      ? "Tungi harakat"
      : "Kunduzgi ovoz berish"}</h3>`;

    if (action && targets.length) {
      html += `
        <label class="field-label" for="targetPlayer">
          O‘yinchini tanlang
        </label>
        <select id="targetPlayer">
          ${targets.map(p =>
            `<option value="${p.user_id}">
              ${escapeHtml(p.player_name)}
            </option>`
          ).join("")}
        </select>
        <button id="actionButton" class="btn primary">
          ${label}
        </button>`;
    } else {
      html += `<p class="muted small">
        Hozir siz uchun harakat mavjud emas.
      </p>`;
    }

    if (isHost) {
      html += `
        <button id="advanceButton" class="btn secondary">
          ${currentRoom.phase === "night"
            ? "KUNNI BOSHLASH"
            : "TUNNI BOSHLASH"}
        </button>`;
    }

    area.innerHTML = html;

    const actionButton = $("actionButton");
    if (actionButton) {
      actionButton.onclick = submitAction;
    }

    const advanceButton = $("advanceButton");
    if (advanceButton) {
      advanceButton.onclick = advancePhase;
    }
  }

  async function submitAction() {
    const target = $("targetPlayer")?.value;
    if (!target || busy) return;

    busy = true;
    try {
      const action = currentRoom.phase === "day"
        ? "vote"
        : myRole === "Komissar"
          ? "investigate"
          : myRole === "Doktor"
            ? "protect"
            : "mafia";

      const { error: err } = await client.rpc(
        "submit_game_action",
        {
          p_room_id: roomId,
          p_target_id: target,
          p_action_type: action
        }
      );

      if (err) throw err;

      error("lobbyError", "");
      alert("Harakatingiz qabul qilindi!");
    } catch (e) {
      alert("Xatolik: " + e.message);
    } finally {
      busy = false;
      await refreshRoom();
    }
  }

  async function advancePhase() {
    if (!isHost || busy) return;

    busy = true;
    try {
      const { data, error: err } = await client.rpc(
        "advance_game_phase",
        { p_room_id: roomId }
      );

      if (err) throw err;

      if (data === "MAFIA_WIN") {
        alert("Mafia jamoasi g‘olib!");
      } else if (data === "TOWN_WIN") {
        alert("Tinch aholi g‘olib!");
      }

      await refreshRoom();
    } catch (e) {
      alert("Bosqich almashtirilmadi: " + e.message);
    } finally {
      busy = false;
      await refreshRoom();
    }
  }

  async function startGame() {
    if (!isHost || !roomId) return;

    try {
      const { error: err } = await client.rpc(
        "start_game",
        { p_room_id: roomId }
      );

      if (err) throw err;

      await refreshRoom();
    } catch (e) {
      error("lobbyError", "O‘yin boshlanmadi: " + e.message);
    }
  }

  function leaveRoom() {
    if (refreshTimer) clearInterval(refreshTimer);

    roomId = null;
    roomCode = null;
    currentRoom = null;
    myRole = null;
    isHost = false;

    show("home");
    refreshTimer = setInterval(() => {
      if (roomId) refreshRoom();
    }, 3000);
  }

  $("createRoom").addEventListener("click", createRoom);
  $("joinRoom").addEventListener("click", joinRoom);
  $("startGame").addEventListener("click", startGame);
  $("leaveRoom").addEventListener("click", leaveRoom);
  $("backHome").addEventListener("click", leaveRoom);

  $("copyCode").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(roomCode || "");
      $("copyCode").textContent = "✓";
    } catch (e) {
      error("lobbyError", "Kodni qo‘lda nusxalang.");
    }
  });

  $("roomCodeInput").addEventListener("input", e => {
    e.target.value = e.target.value
      .toUpperCase().replace(/[^A-Z0-9]/g, "");
  });

  initialize();

  refreshTimer = setInterval(() => {
    if (roomId) refreshRoom();
  }, 3000);
})();
