
import { InlineKeyboard } from "grammy"
import { mkdir, readFile, writeFile, rename } from "node:fs/promises"

const DATA_DIR = "/data/storage"
const DB_FILE = `${DATA_DIR}/profiles.json`
const OWNER_ID = process.env.OWNER_ID

function isOwner(ctx) {
  return Boolean(
    OWNER_ID &&
    ctx.from &&
    String(ctx.from.id) === String(OWNER_ID)
  )
}
let db = {
  profiles: {},
  drafts: {},
}

let writeQueue = Promise.resolve()

// Wczytanie trwałej bazy danych
const dataReady = (async () => {
  await mkdir(DATA_DIR, { recursive: true })

  try {
    const raw = await readFile(DB_FILE, "utf8")
    const saved = JSON.parse(raw)

    db = {
      profiles: saved.profiles ?? {},
      drafts: saved.drafts ?? {},
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error

    await writeFile(
      DB_FILE,
      JSON.stringify(db, null, 2),
      "utf8"
    )
  }
})()

// Bezpieczny zapis danych
async function saveDb() {
  await dataReady

  writeQueue = writeQueue.then(async () => {
    const tempFile = `${DB_FILE}.tmp`

    await writeFile(
      tempFile,
      JSON.stringify(db, null, 2),
      "utf8"
    )

    await rename(tempFile, DB_FILE)
  })

  return writeQueue
}

function userKey(ctx) {
  return String(ctx.from.id)
}

function languageKeyboard() {
  return new InlineKeyboard()
    .text("🇵🇱 Polski", "language:pl")
    .row()
    .text("🇷🇺 Русский", "language:ru")
    .row()
    .text("🇬🇧 English", "language:en")
}

function mainKeyboard() {
  return new InlineKeyboard()
    .text("👤 Utwórz profil", "profile:create")
}

async function askStage(ctx, stage) {
  const messages = {
    language: "Wybierz język korzystania z ЗНАКОМЧИК:",
    age: "Ile masz lat? Wpisz swój wiek cyframi.",
    country: "W jakim kraju mieszkasz? Wpisz nazwę kraju.",
    city: "W jakiej miejscowości mieszkasz? Wpisz jej nazwę.",
    interests:
      "Jakie masz zainteresowania? Wpisz minimum 2, oddzielając je przecinkami.",
    bio:
      "Opowiedz coś o sobie! Co lubisz, jakiej muzyki słuchasz, czym się interesujesz i kogo chcesz poznać?\n\nOpis musi mieć od 50 do 500 znaków.",
    photo:
      "Teraz prześlij zdjęcie profilowe. Może to być Twoje zdjęcie, grafika, awatar lub fotografia zwierzęcia.\n\nNie wysyłaj nagości ani treści seksualnych.",
  }

  if (stage === "language") {
    return ctx.reply(messages[stage], {
      reply_markup: languageKeyboard(),
    })
  }

  return ctx.reply(messages[stage])
}

async function beginRegistration(ctx) {
  await dataReady

  const id = userKey(ctx)

  if (db.profiles[id]) {
    return ctx.reply(
      "Masz już utworzony profil. Jego edycję dodamy w kolejnym etapie."
    )
  }

  if (!db.drafts[id]) {
    db.drafts[id] = {
      stage: "language",
      createdAt: new Date().toISOString(),
    }

    await saveDb()
  }

  await askStage(ctx, db.drafts[id].stage)
}

export function registerCommands(bot) {
    // PANEL ADMINISTRACYJNY
  bot.command("admin", async (ctx) => {
    if (!isOwner(ctx)) {
      return ctx.reply("⛔ Nie masz dostępu do panelu administratora.")
    }

    await dataReady

    const pending = Object.values(db.profiles).filter(
      (profile) => profile.status === "pending_review"
    ).length

    const keyboard = new InlineKeyboard()
      .text(`📋 Oczekujące profile: ${pending}`, "admin:pending")
      .row()
      .text("📊 Statystyki", "admin:stats")

    await ctx.reply(
      `⚙️ PANEL ADMINISTRACYJNY

Witaj, właścicielu ЗНАКОМЧИК!

Wybierz, co chcesz zrobić:`,
      { reply_markup: keyboard }
    )
  })

  bot.callbackQuery("admin:pending", async (ctx) => {
  if (!isOwner(ctx)) {
    return ctx.answerCallbackQuery({
      text: "Brak dostępu!",
      show_alert: true,
    })
  }

  await dataReady
  await ctx.answerCallbackQuery()

  const pending = Object.values(db.profiles).filter(
    (profile) => profile.status === "pending_review"
  )

  if (pending.length === 0) {
    return ctx.reply("📭 Nie ma profili oczekujących na moderację.")
  }

  await ctx.reply(`📋 Oczekujące profile: ${pending.length}`)

  for (const profile of pending) {
    const caption = `👤 NOWY PROFIL

Wiek: ${profile.age}
Kraj: ${profile.country}
Miasto: ${profile.city}

Zainteresowania:
${profile.interests.join(", ")}

Opis:
${profile.bio}

ID: ${profile.userId}`

    const keyboard = new InlineKeyboard()
      .text("✅ Akceptuj", `admin:approve:${profile.userId}`)
      .text("❌ Odrzuć", `admin:reject:${profile.userId}`)

    await ctx.api.sendPhoto(
      ctx.chat.id,
      profile.photoFileId,
      {
        caption,
        reply_markup: keyboard,
      }
    )
  }
})
// AKCEPTOWANIE I ODRZUCANIE PROFILI
bot.callbackQuery(/^admin:(approve|reject):(\d+)$/, async (ctx) => {
  if (!isOwner(ctx)) {
    return ctx.answerCallbackQuery({
      text: "Brak dostępu!",
      show_alert: true,
    })
  }

  await dataReady

  const action = ctx.match[1]
  const userId = ctx.match[2]
  const profile = db.profiles[userId]

  if (!profile || profile.status !== "pending_review") {
    return ctx.answerCallbackQuery({
      text: "Ten profil nie oczekuje już na moderację.",
      show_alert: true,
    })
  }

  profile.status = action === "approve" ? "approved" : "rejected"
  profile.reviewedAt = new Date().toISOString()

  await saveDb()
  await ctx.answerCallbackQuery({
    text: action === "approve"
      ? "Profil zaakceptowany!"
      : "Profil odrzucony!",
  })

  await ctx.editMessageReplyMarkup({
    reply_markup: new InlineKeyboard(),
  })

  try {
    await ctx.api.sendMessage(
      userId,
      action === "approve"
        ? "✅ Twój profil został zaakceptowany!"
        : "❌ Twój profil nie został zaakceptowany. Możesz skontaktować się z administracją."
    )
  } catch (error) {
    // Użytkownik może mieć zablokowanego bota.
  }

  await ctx.reply(
    action === "approve"
      ? `✅ Zaakceptowano profil użytkownika ${userId}.`
      : `❌ Odrzucono profil użytkownika ${userId}.`
  )
})
  
  // START
  bot.command("start", async (ctx) => {
    await dataReady

    const id = userKey(ctx)

    if (db.profiles[id]) {
      return ctx.reply(
        "Twój profil został już przesłany do moderacji. ❤️"
      )
    }

    const keyboard = db.drafts[id]
      ? new InlineKeyboard().text(
          "▶️ Kontynuuj rejestrację",
          "profile:continue"
        )
      : mainKeyboard()

    await ctx.reply(
      `Привет! ❤️

Witaj w ЗНАКОМЧИК!

Tutaj możesz poznawać ludzi, rozmawiać i nawiązywać nowe znajomości.

Szacunek to podstawa. Nie tolerujemy nienawiści, rasizmu, ksenofobii, homofobii, transfobii ani nękania.

Utwórz swój profil, aby rozpocząć!`,
      { reply_markup: keyboard }
    )
  })

  // HELP
  bot.command("help", async (ctx) => {
    await ctx.reply(
      `КОМАНДЫ / KOMENDY

/start - Rozpocznij
/help - Pomoc
/register - Utwórz profil
/cancel - Anuluj rejestrację
/ping - Sprawdź bota
/id - Twoje ID`
    )
  })

  // REGISTER
  bot.command("register", async (ctx) => {
    await beginRegistration(ctx)
  })

  // CANCEL
  bot.command("cancel", async (ctx) => {
    await dataReady

    delete db.drafts[userKey(ctx)]
    await saveDb()

    await ctx.reply(
      "Rejestracja została anulowana. Możesz wrócić do niej komendą /register."
    )
  })

  // CREATE PROFILE BUTTON
  bot.callbackQuery("profile:create", async (ctx) => {
    await ctx.answerCallbackQuery()
    await beginRegistration(ctx)
  })

  // CONTINUE REGISTRATION BUTTON
  bot.callbackQuery("profile:continue", async (ctx) => {
    await dataReady
    await ctx.answerCallbackQuery()

    const draft = db.drafts[userKey(ctx)]

    if (!draft) {
      return ctx.reply("Nie znaleziono rozpoczętej rejestracji. Użyj /register.")
    }

    await askStage(ctx, draft.stage)
  })

  // LANGUAGE
  bot.callbackQuery(/^language:(pl|ru|en)$/, async (ctx) => {
    await dataReady
    await ctx.answerCallbackQuery()

    const draft = db.drafts[userKey(ctx)]

    if (!draft || draft.stage !== "language") return

    draft.language = ctx.match[1]
    draft.stage = "age"

    await saveDb()
    await askStage(ctx, "age")
  })

  // PING
  bot.command("ping", async (ctx) => {
    await ctx.reply("Pong! ❤️")
  })

  // ID
  bot.command("id", async (ctx) => {
    await ctx.reply(
      `Twoje Telegram ID: ${ctx.from?.id ?? "unknown"}`
    )
  })

  // TEXT ANSWERS
  bot.on("message:text", async (ctx) => {
    await dataReady

    const id = userKey(ctx)
    const draft = db.drafts[id]

    if (!draft) return

    const answer = ctx.message.text.trim()

    if (draft.stage === "age") {
      const age = Number(answer)

      if (!Number.isInteger(age) || age < 13 || age > 120) {
        return ctx.reply(
          "Podaj prawidłowy wiek. Rejestracja jest dostępna od 13 lat."
        )
      }

      draft.age = age
      draft.audience = age < 18 ? "minor" : "adult"
      draft.ageBand =
        age <= 15 ? "13-15" :
        age < 18 ? "16-17" : "18+"

      draft.stage = "country"
      await saveDb()
      return askStage(ctx, "country")
    }

    if (draft.stage === "country") {
      if (answer.length < 2 || answer.length > 60) {
        return ctx.reply("Wpisz prawidłową nazwę kraju.")
      }

      draft.country = answer
      draft.stage = "city"

      await saveDb()
      return askStage(ctx, "city")
    }

    if (draft.stage === "city") {
      if (answer.length < 2 || answer.length > 80) {
        return ctx.reply("Wpisz prawidłową nazwę miejscowości.")
      }

      draft.city = answer
      draft.stage = "interests"

      await saveDb()
      return askStage(ctx, "interests")
    }

    if (draft.stage === "interests") {
      const interests = answer
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)

      if (interests.length < 2 || interests.length > 8) {
        return ctx.reply(
          "Podaj od 2 do 8 zainteresowań, oddzielając je przecinkami."
        )
      }

      draft.interests = interests
      draft.stage = "bio"

      await saveDb()
      return askStage(ctx, "bio")
    }

    if (draft.stage === "bio") {
      if (answer.length < 50 || answer.length > 500) {
        return ctx.reply(
          `Opis musi mieć od 50 do 500 znaków. Obecnie ma ${answer.length}.`
        )
      }

      draft.bio = answer
      draft.stage = "photo"

      await saveDb()
      return askStage(ctx, "photo")
    }

    if (draft.stage === "photo") {
      return ctx.reply(
        "Na tym etapie potrzebujemy zdjęcia. Prześlij je jako fotografię, nie jako tekst."
      )
    }
  })

  // PROFILE PHOTO
  bot.on("message:photo", async (ctx) => {
    await dataReady

    const id = userKey(ctx)
    const draft = db.drafts[id]

    if (!draft || draft.stage !== "photo") return

    const photo = ctx.message.photo.at(-1)

    db.profiles[id] = {
      userId: id,
      language: draft.language,
      age: draft.age,
      audience: draft.audience,
      ageBand: draft.ageBand,
      country: draft.country,
      city: draft.city,
      cityVisibility: "hidden",
      interests: draft.interests,
      bio: draft.bio,
      photoFileId: photo.file_id,
      status: "pending_review",
      createdAt: new Date().toISOString(),
    }

    delete db.drafts[id]

    await saveDb()

    await ctx.reply(
      `Dziękujemy! ❤️

Twój profil został przesłany do moderacji.

Nie będzie publicznie widoczny, dopóki nie zostanie sprawdzony.

Po zatwierdzeniu będziesz mógł rozpocząć korzystanie z ЗНАКОМЧИК.`
    )
  })
}
