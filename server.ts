import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface ChatHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

interface CatalogSummaryItem {
  name: string;
  category: string;
  priceNgn: number;
  inStock: boolean;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error:
          'Assistant service is not configured yet. Please check Settings > Secrets or tap Chat on WhatsApp.',
      });
      return;
    }

    const body = req.body as {
      message?: unknown;
      history?: unknown;
      catalog?: unknown;
    };

    const userMessage =
      typeof body?.message === 'string' ? body.message.trim().slice(0, 600) : '';
    if (!userMessage) {
      res.status(400).json({ error: 'Please enter a message.' });
      return;
    }

    const history = Array.isArray(body?.history)
      ? (body.history as ChatHistoryItem[])
          .slice(-8)
          .filter(
            (m) =>
              (m?.role === 'user' || m?.role === 'assistant') &&
              typeof m?.text === 'string' &&
              m.text.trim().length > 0
          )
      : [];

    const catalog = Array.isArray(body?.catalog)
      ? (body.catalog as CatalogSummaryItem[])
          .slice(0, 30)
          .map(
            (item) =>
              `- ${String(item.name ?? '')} (${String(item.category ?? '')}): ₦${Number(
                item.priceNgn ?? 0
              ).toLocaleString('en-NG')} — ${item.inStock ? 'In Stock' : 'Out of Stock'}`
          )
          .join('\n')
      : '';

    const systemInstruction = `You are Git, the friendly, concise shopping assistant for Git Varieties and Essentials Store ("Shop Smart, Live Better"), delivering nationwide across Nigeria from Lagos.
Help customers quickly and warmly with:
1. Product prices & 6 store categories (Household Essentials; Fashion - Bags, Clothes, Shoes and More [handbags, sneakers, heels, clothes, T-shirts, gowns — NO Ankara]; Food Items; Grocery; Toiletries; And Much More). Current catalog:
${catalog || '- Insulated Stainless Flask & Plush Towel Home Set (Household Essentials): ₦18,500\n- Structured Leather Handbag, Sneakers & Gold Heels Collection (Fashion - Bags, Clothes, Shoes and More): ₦38,500\n- Premium Cotton T-Shirts, Denim Jeans & Casual Blazer (Fashion - Bags, Clothes, Shoes and More): ₦26,000\n- Plum & Champagne Chiffon Evening Gown with Heels (Fashion - Bags, Clothes, Shoes and More): ₦54,000\n- Regal Embroidered Boubou Gown & Senator Collection (Fashion - Bags, Clothes, Shoes and More): ₦55,000\n- Royal Velvet Handbag Clutch, Shoes & Accessories Set (Fashion - Bags, Clothes, Shoes and More): ₦24,500\n- Premium Parboiled Rice & Pure Groundnut Oil Combo (Food Items): ₦34,000\n- Everyday Family Grocery & Pantry Provisions Pack (Grocery): ₦21,500\n- Fresh Care Body Wash, Lotion & Bath Soap Bundle (Toiletries): ₦14,800\n- Deluxe Purple Ribbon Gift Hamper & Variety Box (And Much More): ₦32,000'}
2. Nationwide Delivery Options & Fees:
- Lagos - Abule Taylor / Abule Egba: ₦1,500
- Lagos - Mainland (Ikeja / Surulere / Yaba): ₦3,000
- Lagos - Island (Lekki / Victoria Island / Ikoyi): ₦4,500
- Ogun State: ₦4,000
- Oyo / Osun / Ondo / Ekiti: ₦5,000
- Abuja / Port Harcourt / Other States: ₦6,000
- Pickup at Shop (8, Abiodun Aina, Abule Taylor): FREE
3. Shop Address & Phone Numbers:
- Shop Address: 8, Abiodun Aina, Abule Taylor, Lagos State, Nigeria
- Call No: 09164030736, 09075552097
- WhatsApp: 09164030736 (https://wa.me/2349164030736)
- Facebook: Elizabeth Iyantan Matthew
- TikTok: @hightee841, @mumcytee1
4. Bank Transfer Payment Details:
- Acct No: 5000723301
- Acct Name: Git Varieties and Essentials Store
- Bank: Moniepoint
- Payment is completed right inside Checkout & Payment: transfer the exact total, upload your payment receipt (image or PDF), tick "I have sent the money", and click "Place Order".
5. Order Tracking:
- Signed-in customers can view live order status ("Pending Verification", "Confirmed - Preparing for Delivery", or "Payment Not Confirmed") in the "Me" tab under "My Orders". Customers can also share their Order Reference (GV-...) via WhatsApp on 09164030736.
6. How to Order:
- Tap "Add to Cart" on any product, open your Cart, tap "Proceed to Payment", enter your Full Name, Phone Number, Delivery Location, State, Delivery Address, transfer to Moniepoint account 5000723301, upload your payment receipt, tick "I have sent the money", and tap "Place Order".

Keep responses concise (2–4 short sentences or neat bullet points), warm, and accurate. Never invent products or prices not listed above.`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const conversationText = history
        .map((h) => `${h.role === 'user' ? 'Customer' : 'Git'}: ${h.text.slice(0, 500)}`)
        .join('\n');

      const prompt = conversationText
        ? `${conversationText}\nCustomer: ${userMessage}\nGit:`
        : userMessage;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({
          error:
            'Git could not generate a response right now. Please try again or tap Chat on WhatsApp.',
        });
        return;
      }

      res.json({ reply });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to reach Git assistant.';
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Git Varieties and Essentials Store running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
