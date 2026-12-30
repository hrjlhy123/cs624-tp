import "dotenv/config";
import OpenAI from "openai";

let openai = null;

function getOpenAIClient() {
  if (!process.env.OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY is missing. Using fallback AI answer.");
    return null;
  }

  if (!openai) {
    openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  return openai;
}

export async function generator(model) {
  if (model === "constant-pass") return async () => "pass";
  if (model === "gpt-4o") {
    return async ({ prompt, signal }) => {
      const reply = await GPT(model, null, prompt, signal);
      return reply?.message?.content || "not sure";
    };
  }
  const { connectLocal } = await import("./lab/local.js");
  const local = await connectLocal(model);
  return async ({ prompt, seed, signal }) => {
    const result = await local.call(prompt, seed, "answer", signal);
    if (result.error) throw Error(result.error);
    return result.visible;
  };
}

export async function GPT(model, base64Image, message = null, signal) {
  const client = getOpenAIClient();
  if (!client) return null;

  try {
    const response = await client.chat.completions.create({
      model,
      messages: [
        {
          role: "user",
          content: [
            message && {
              type: "text",
              text: message,
            },
            base64Image && {
              type: "image_url",
              image_url: {
                url: base64Image,
              },
            },
          ].filter(Boolean),
        },
      ],
    }, { signal });

    return response.choices[0];
  } catch (error) {
    console.error("Failed to process GPT:", error);
    return null;
  }
}
