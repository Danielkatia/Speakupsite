# Speak Up + WATI Backend

This version connects the Speak Up website to WATI through a Node.js backend.

## Architecture

`Browser -> Speak Up Node backend -> WATI API -> WhatsApp`

`WhatsApp -> WATI webhook -> Speak Up Node backend -> WATI session reply`

The WATI token is never exposed to browser JavaScript.

## 1. Configure WATI

In WATI, open **API Docs** and copy your API Endpoint URL and Bearer Token. WATI documents these credentials as the values required to authenticate API calls. The current WATI documentation recommends API V3 for new integrations, while the session-message endpoint used here is the documented `/api/v1/sendSessionMessage/{whatsappNumber}` route and remains available. 

Create `.env` from `.env.example` and set:

- `WATI_API_ENDPOINT`
- `WATI_API_TOKEN`
- `WATI_CHANNEL_NUMBER=254740217065`
- `WATI_WEBHOOK_SECRET`
- `ALLOWED_ORIGINS`

## 2. Install and run

```bash
npm install
npm start
```

The site will be available at `http://localhost:3000`.

## 3. Deploy

Deploy the Node application to a public HTTPS host such as Render, Railway, Fly.io, a VPS, or another Node-compatible service.

Set all `.env` variables in the host's secret/environment settings. Do not commit `.env` or the WATI token.

## 4. Configure the WATI webhook

In WATI go to **Connectors -> Webhooks -> Add Webhook** and use:

```text
https://YOUR-DOMAIN.example.com/webhooks/wati?secret=YOUR_WATI_WEBHOOK_SECRET
```

Enable incoming/message events. WATI documents that webhooks can deliver received-message and sent-message/status events and expects the webhook endpoint to return HTTP 200. WATI may retry failed webhook deliveries, so the endpoint acknowledges quickly and performs the auto-reply afterward.

## 5. How the chatbot works

### Website Talk to Us

The Talk to Us menu provides:

- quick replies
- a lightweight browser assistant
- an Open WhatsApp Chat button
- an optional phone-number field that sends a session message through the backend/WATI API

The WATI session-message API requires an opened WhatsApp session. For business-initiated messages outside the active session window, configure an approved WATI template and use WATI's template-message API instead.

### WhatsApp inbound chatbot

When a user messages the Speak Up WhatsApp number, WATI calls `/webhooks/wati`. The backend extracts the incoming message and sends a contextual reply through WATI.

The assistant logic is deliberately simple and safe to replace with your preferred AI service later.

## 6. Production recommendations

- Use HTTPS only.
- Store WATI credentials in environment secrets.
- Use a strong random `WATI_WEBHOOK_SECRET`.
- Restrict `ALLOWED_ORIGINS` to your actual domains.
- Replace the sample rule-based assistant with an approved AI service if required.
- Add persistent conversation storage if you need customer history.
- Add an operator handoff/assignment flow for human support.
- Configure approved WATI templates for business-initiated messages outside active sessions.

## Contact form email delivery (EmailJS)

The contact form is configured to send submissions through **EmailJS**, using its free plan, directly to:

`ent.dantech@gmail.com`

EmailJS currently offers a free plan with up to 200 requests/month. It supports Gmail as a connected email service and provides a browser SDK for contact forms.

### One-time EmailJS setup

1. Create a free account at EmailJS.
2. Add/connect a **Gmail** email service using `ent.dantech@gmail.com`.
3. Create a contact-form email template.
4. Set the template's **To Email** to `ent.dantech@gmail.com`.
5. Set **Reply To** to `{{email}}` so you can reply directly to the visitor.
6. Use these template variables:
   - `{{name}}`
   - `{{email}}`
   - `{{subject}}`
   - `{{message}}`
7. Copy your EmailJS **Public Key**, **Service ID**, and **Template ID**.
8. Open `script.js` and replace:

```text
YOUR_EMAILJS_PUBLIC_KEY
YOUR_EMAILJS_SERVICE_ID
YOUR_EMAILJS_TEMPLATE_ID
```

The recipient address is already configured as `ent.dantech@gmail.com` in the website configuration.

### Recommended EmailJS template

Subject:

`Speak Up website enquiry: {{subject}}`

Body:

`New message received from the Speak Up website.\n\nName: {{name}}\nEmail: {{email}}\nSubject: {{subject}}\n\nMessage:\n{{message}}`

Because EmailJS uses a public browser key, do not put a private API secret into `script.js`.
