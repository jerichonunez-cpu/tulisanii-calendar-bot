require('dotenv').config();

const fs = require('fs');

// Recreate google-credentials.json on Render
if (process.env.GOOGLE_CREDENTIALS_BASE64) {

  const decoded = Buffer.from(
    process.env.GOOGLE_CREDENTIALS_BASE64,
    'base64'
  ).toString('utf8');

  fs.writeFileSync(
    'google-credentials.json',
    decoded
  );

}

const { google } = require('googleapis');
const { Client, GatewayIntentBits } = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

const auth = new google.auth.GoogleAuth({
  keyFile: 'google-credentials.json',
  scopes: ['https://www.googleapis.com/auth/calendar']
});

const calendar = google.calendar({
  version: 'v3',
  auth
});

// PUT YOUR REAL CALENDAR ID HERE
const CALENDAR_ID = '6dff2c92f878e35848068811b62b28e7fe62e8557d898fdb3506bdcb1c6e1e10@group.calendar.google.com';

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

function getNextWeekday(dayName) {

  const days = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6
  };

  const today = new Date();

  const targetDay = days[dayName.toLowerCase()];

  const currentDay = today.getDay();

  let diff = targetDay - currentDay;

  if (diff <= 0) {
    diff += 7;
  }

  const result = new Date(today);

  result.setDate(today.getDate() + diff);

  return result;

}

client.on('messageCreate', async (message) => {

  // Only SpawnTimerBot
  if (message.author.username !== 'SpawnTimerBot') return;

  // Optional: Restrict to one channel only
  // if (message.channel.id !== 'YOUR_CHANNEL_ID') return;

  // Must contain embeds
  if (message.embeds.length === 0) return;

  const embed = message.embeds[0];

  // Must contain fields
  if (!embed.data.fields || embed.data.fields.length === 0) return;

  console.log('====================');
  console.log('SPAWN TIMER DETECTED');

  for (const field of embed.data.fields) {

    const sectionName = field.name.toLowerCase();

    console.log(`SECTION: ${field.name}`);

    const lines = field.value.split('\n');

    for (const line of lines) {

      // Only TULISANII
      if (!line.includes('TULISANII')) continue;

      // Remove Discord markdown
      const cleanLine = line.replace(/\*\*/g, '');

      console.log(`PROCESSING: ${cleanLine}`);

      const match = cleanLine.match(/(.*)\((.*)\) - (.*)/);

      if (!match) continue;

      const bossName = match[1].trim();

      const timeText = match[2].trim();

      const guild = match[3].trim();

      console.log(`FOUND BOSS: ${bossName}`);

      let eventDate;

      // TODAY SECTION
      if (sectionName.includes('today')) {

        eventDate = new Date();

        const [time, meridian] = timeText.split(' ');

        let [hours, minutes] = time.split(':');

        hours = parseInt(hours);

        minutes = parseInt(minutes);

        if (meridian === 'PM' && hours !== 12) {
          hours += 12;
        }

        if (meridian === 'AM' && hours === 12) {
          hours = 0;
        }

        eventDate.setHours(hours);
        eventDate.setMinutes(minutes);
        eventDate.setSeconds(0);

      }

      // TOMORROW SECTION
      else if (sectionName.includes('tomorrow')) {

        eventDate = new Date();

        eventDate.setDate(eventDate.getDate() + 1);

        const [time, meridian] = timeText.split(' ');

        let [hours, minutes] = time.split(':');

        hours = parseInt(hours);

        minutes = parseInt(minutes);

        if (meridian === 'PM' && hours !== 12) {
          hours += 12;
        }

        if (meridian === 'AM' && hours === 12) {
          hours = 0;
        }

        eventDate.setHours(hours);
        eventDate.setMinutes(minutes);
        eventDate.setSeconds(0);

      }

      // UPCOMING SECTION
      else {

        const parts = timeText.split(' ');

        const weekday = parts[0];

        const time = parts[1];

        const meridian = parts[2];

        eventDate = getNextWeekday(weekday);

        let [hours, minutes] = time.split(':');

        hours = parseInt(hours);

        minutes = parseInt(minutes);

        if (meridian === 'PM' && hours !== 12) {
          hours += 12;
        }

        if (meridian === 'AM' && hours === 12) {
          hours = 0;
        }

        eventDate.setHours(hours);
        eventDate.setMinutes(minutes);
        eventDate.setSeconds(0);

      }

      if (isNaN(eventDate)) {

        console.log('INVALID DATE');

        continue;

      }

      const endDate = new Date(
        eventDate.getTime() + 15 * 60000
      );

      try {

        // DUPLICATE CHECK
        const existingEvents = await calendar.events.list({
          calendarId: CALENDAR_ID,
          timeMin: new Date(eventDate.getTime() - 5 * 60000).toISOString(),
          timeMax: new Date(eventDate.getTime() + 5 * 60000).toISOString(),
          q: `${bossName} - ${guild}`,
          singleEvents: true,
          orderBy: 'startTime'
        });

        if (existingEvents.data.items.length > 0) {

          console.log(`SKIPPED DUPLICATE: ${bossName}`);

          continue;

        }

        // CREATE EVENT
        await calendar.events.insert({
          calendarId: CALENDAR_ID,
          requestBody: {
            summary: `${bossName} - ${guild}`,
            description: 'Imported from SpawnTimerBot',
            start: {
              dateTime: eventDate.toISOString()
            },
            end: {
              dateTime: endDate.toISOString()
            }
          }
        });

        console.log(`CREATED EVENT: ${bossName}`);

      } catch (err) {

        console.error('GOOGLE CALENDAR ERROR');
        console.error(err.message);

      }

    }

  }

});

client.login(process.env.DISCORD_TOKEN);