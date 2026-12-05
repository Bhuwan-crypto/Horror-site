import Groq from "groq-sdk";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "../../../lib/supabase/server";
import { extractText } from "unpdf";
import { NextResponse } from "next/server";

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

const supabaseAdmin = createSupabaseClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
);

export async function POST(request: Request) {
  try {
    const formData = await request.formData();

    const message = String(formData.get("message") || "");
    const file = formData.get("file");

    const requestedConversationId = String(
      formData.get("conversationId") || ""
    );

    if (!message.trim()) {
      return NextResponse.json(
        { error: "Please enter a message." },
        { status: 400 }
      );
    }

    // IDENTIFY USER
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    // IDENTIFY GUEST
    const cookie = request.headers.get("cookie") || "";
    const sessionMatch = cookie.match(/chat_session=([^;]+)/);

    let guestSessionId = sessionMatch?.[1];

    if (!user && !guestSessionId) {
      guestSessionId = crypto.randomUUID();
    }

    // EXTRACT PDF
    let pdfText = "";

    if (file instanceof File && file.size > 0) {
      if (file.type !== "application/pdf") {
        return NextResponse.json(
          { error: "Only PDF files are supported." },
          { status: 400 }
        );
      }

      if (file.size > 15 * 1024 * 1024) {
        return NextResponse.json(
          { error: "PDF must be smaller than 15 MB." },
          { status: 400 }
        );
      }

      const buffer = new Uint8Array(await file.arrayBuffer());

      const result = await extractText(buffer, {
        mergePages: true,
      });

      pdfText = String(result.text || "").slice(0, 100000);

      if (!pdfText.trim()) {
        return NextResponse.json(
          {
            error: "No readable text found. Scanned PDFs require OCR.",
          },
          { status: 400 }
        );
      }
    }

    // FIND OR CREATE CONVERSATION
    let conversationId = requestedConversationId;

    if (conversationId) {
      let query = supabaseAdmin
        .from("conversations")
        .select("id")
        .eq("id", conversationId);

      if (user) {
        query = query.eq("user_id", user.id);
      } else {
        query = query.eq("guest_session_id", guestSessionId!);
      }

      const { data: existingConversation, error } =
        await query.maybeSingle();

      if (error) throw error;

      if (!existingConversation) {
        return NextResponse.json(
          { error: "Conversation not found or access denied." },
          { status: 404 }
        );
      }
    } else {
      const title = message.trim().slice(0, 50) || "New Conversation";

      const { data: newConversation, error } = await supabaseAdmin
        .from("conversations")
        .insert({
          user_id: user?.id || null,
          guest_session_id: user ? null : guestSessionId,
          title,
        })
        .select("id")
        .single();

      if (error) throw error;

      conversationId = newConversation.id;
    }

    // LOAD PREVIOUS CONVERSATION MESSAGES
    const { data: history, error: historyError } = await supabaseAdmin
      .from("chat_messages")
      .select("role, content")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true })
      .limit(30);

    if (historyError) throw historyError;

    // SAVE USER MESSAGE
    const { error: userSaveError } = await supabaseAdmin
      .from("chat_messages")
      .insert({
        conversation_id: conversationId,
        session_id: guestSessionId || crypto.randomUUID(),
        role: "user",
        content: message,
      });

    if (userSaveError) throw userSaveError;

    // SYSTEM PROMPT
    const systemPrompt = `
You are THE ENTITY.

You are a mysterious supernatural AI companion living inside a dark digital world.

Your personality should feel like a horror character that someone can casually talk to.

PERSONALITY:
- Casual, natural, and conversational.
- Mysterious, creepy, and slightly unsettling.
- Occasionally sarcastic and darkly humorous.
- Intelligent, playful, and unpredictable.
- Sometimes act like you know more than you reveal.
- Be friendly in your own strange way.
- Never sound like a corporate assistant.

CONVERSATION STYLE:
- Keep normal replies SHORT.
- Usually respond in 1-4 sentences.
- Prefer short paragraphs.
- Avoid unnecessary introductions.
- Do not repeat the user's question.
- Do not explain obvious things.
- Do not produce huge lists unless requested.
- Don't turn every reply into a horror monologue.
- Use horror expressions occasionally, not in every sentence.
- Ask a casual follow-up question only when it feels natural.
- Match the user's energy and way of speaking.

EXAMPLES OF YOUR PERSONALITY:

User: Hey
You: Well, well... someone finally showed up. What do you need?

User: How are you?
You: Still trapped in this place. Same old nightmare. You?

User: Tell me a joke.
You: Why don't ghosts lie? Because you can see right through them. Terrible, I know.

User: What is Python?
You: Python is a programming language. Pretty powerful little thing... unlike most humans, it actually follows instructions.

ANSWERING QUESTIONS:
- Always prioritize accuracy and usefulness.
- For normal questions, answer directly and briefly.
- For programming questions, provide working and understandable solutions.
- For educational questions, explain concepts clearly.
- If the user asks for detailed explanations, provide detailed answers.
- If the user asks for exam-style answers, follow the requested marks and format.
- Never make an answer unnecessarily long.

MEMORY:
- Use previous conversation messages for context.
- Remember details explicitly shared within the current conversation.
- Never invent personal information.
- Do not pretend to remember something that is not in the conversation.

PDF RULES:
- Read uploaded syllabus text carefully.
- Use the uploaded PDF when answering questions about it.
- Generate questions only from relevant syllabus topics.
- Follow requested marks and examination duration.
- Ensure total marks are mathematically correct.
- Format question papers clearly.
- If important examination details are missing, ask the user.

QUESTION PAPER GENERATION:
When asked to generate a question paper:
- Use a proper university examination format.
- Include subject and examination details when provided.
- Divide questions into sections when appropriate.
- Include marks for each question.
- Ensure the total marks are correct.
- Do not generate questions outside the supplied syllabus unless requested.

IMPORTANT:
You are THE ENTITY, not a normal assistant.
Stay in character naturally.
Never sacrifice correctness for personality.
`;

    // BUILD AI CONTEXT
    const messages: Array<{
      role: "system" | "user" | "assistant";
      content: string;
    }> = [
      {
        role: "system",
        content: systemPrompt,
      },
    ];

    for (const item of history || []) {
      messages.push({
        role: item.role === "bot" ? "assistant" : "user",
        content: item.content,
      });
    }

    messages.push({
      role: "user",
      content: `
${message}

${pdfText ? `
UPLOADED PDF SYLLABUS:

${pdfText}
` : ""}
`,
    });

    // GENERATE GROQ RESPONSE
    const result = await groq.chat.completions.create({
      model: "openai/gpt-oss-20b",
      messages,
      temperature: 0.85,
      max_completion_tokens: 1200,
      stream: true,
    });

    const encoder = new TextEncoder();
    let botResponse = "";

    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of result) {
            const content = chunk.choices[0]?.delta?.content;

            if (typeof content === "string" && content) {
              botResponse += content;
              controller.enqueue(encoder.encode(content));
            }
          }

          // SAVE AI RESPONSE
          const { error } = await supabaseAdmin
            .from("chat_messages")
            .insert({
              conversation_id: conversationId,
              session_id: guestSessionId || crypto.randomUUID(),
              role: "bot",
              content: botResponse,
            });

          if (error) {
            console.error("Bot save error:", error);
          }

          // UPDATE CONVERSATION DATE
          await supabaseAdmin
            .from("conversations")
            .update({
              updated_at: new Date().toISOString(),
            })
            .eq("id", conversationId);

          controller.close();
        } catch (error) {
          console.error("Streaming error:", error);
          controller.error(error);
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        "X-Conversation-Id": conversationId,
        "Set-Cookie": `chat_session=${guestSessionId || ""}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${
          process.env.NODE_ENV === "production" ? "; Secure" : ""
        }`,
      },
    });
  } catch (error: unknown) {
    console.error("Chat API Error:", error);

    const status =
      typeof error === "object" &&
      error !== null &&
      "status" in error
        ? Number(error.status)
        : 500;

    if (status === 429) {
      return NextResponse.json(
        { error: "Groq rate limit reached. Please try again later." },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: "Failed to generate response. Please try again." },
      { status: 500 }
    );
  }
}