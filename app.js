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

  function makeCode() {
    return Math.random().toString(36).slice(2, 8).toUpperCase();
  }

  async function initialize() {
    try {
      if (!window.supabase || !window.SUPABASE_URL || !window.SUPABASE_KEY) {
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

      const params = new URLSearchParams(location.search);
      const invited = params.get("room");

      if (invited) {
        $("roomCodeInput").value = invited.toUpperCase();
      }
    } catch (e) {
      console.error(e);
      error("homeError", "Ulanish xatosi: " + e.message);
    }
  }

  async function createRoom() {
    error("homeError", "");

    const name = cleanName();
    if (!name) {
      error("homeError", "Avval ismingizni kiriting.");
      return;
    }

    if (!client || !uid) {
      error("homeError", "Ulanish tayyor emas. Sahifani yangilang.");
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

    if (!client || !uid) {
      error("homeError", "Ulanish tayyor emas.");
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
    if (!client || !roomId) return;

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
          <span class="avatar">${escapeHtml((p.player_name || "?")[0].toUpperCase())}</span>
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

      if (currentRoom.status === "started") {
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

    $("phasePill").textContent = "O‘YIN BOSHLANDI";
    $("gameTitle").textContent = "Sizning rolingiz";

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

    const role = data?.role || "Rol topilmadi";

    $("myRole").textContent = role.toUpperCase();

    const descriptions = {
      Don: "Mafia jamoasining yetakchisi.",
      Mafia: "Mafia jamoasidasiz.",
      Komissar: "Sizning vazifangiz o‘yinchilarni tekshirish.",
      Doktor: "Sizning vazifangiz o‘yinchilarni himoya qilish.",
      "Tinch aholi": "Shubhali o‘yinchilarni muhokama qiling."
    };

    $("roleDescription").textContent =
      descriptions[role] || "";

    $("gamePlayers").innerHTML = players.map(p =>
      `<li>
        <span class="avatar">${escapeHtml((p.player_name || "?")[0].toUpperCase())}</span>
        ${escapeHtml(p.player_name)}
      </li>`
    ).join("");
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
    isHost = false;

    show("home");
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
