
import { InlineKeyboard } from "grammy"

export function registerCommands(bot) {

  // START
  bot.command("start", (ctx) =>
    ctx.reply(`Привет, ${ctx.from?.first_name ?? "друг"}! ❤️
Добро пожаловать в ЗНАКОМЧИК!

Я создана полькой для всех!
Здесь можно знакомиться, общаться и находить новых друзей.

Witaj w ЗНАКОМЧИК! ❤️
Zostałam stworzona przez Polkę dla każdego!
Tutaj możesz poznawać ludzi, rozmawiać i nawiązywać nowe znajomości.

Уважение обязательно. Ненависть, расизм, ксенофобия, гомофобия, трансфобия и травля запрещены.

Szacunek to podstawa. Nie tolerujemy nienawiści, rasizmu, ksenofobii, homofobii, transfobii ani nękania.`, {
      reply_markup: new InlineKeyboard().text("❤️ Ping", "ping"),
    }),
  )

  // HELP
  bot.command("help", (ctx) =>
    ctx.reply(`КОМАНДЫ / KOMENDY

/start - Начать / Rozpocznij
/help - Помощь / Pomoc
/ping - Проверка бота / Sprawdź bota
/id - Твой ID / Twoje ID

Больше функций скоро появится!
Więcej funkcji pojawi się wkrótce! ❤️`),
  )

  // PING
  bot.command("ping", (ctx) => ctx.reply("Pong! ❤️"))

  // ID
  bot.command("id", async (ctx) => {
  console.log("[bot] /id command received")
  await ctx.reply(`Twoje Telegram ID: ${ctx.from.id}`)
})
  )

  // BUTTON
  bot.callbackQuery("ping", (ctx) =>
    ctx.answerCallbackQuery({ text: "Pong! ❤️" }),
  )

  // TEXT
  bot.on("message:text", (ctx) => ctx.reply(ctx.message.text))
}
