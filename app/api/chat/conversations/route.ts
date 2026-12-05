import { NextRequest, NextResponse } from "next/server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "../../../../lib/supabase/server";

// SUPABASE ADMIN CLIENT
const supabaseAdmin = createSupabaseClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
);

// GET CONVERSATIONS OR MESSAGES
export async function GET(request: NextRequest) {
  try {
    // CHECK AUTHENTICATED USER
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    // GUEST SESSION
    const guestSessionId = request.cookies.get("chat_session")?.value;

    if (!user && !guestSessionId) {
      return NextResponse.json({
        conversations: [],
        messages: [],
      });
    }

    // CHECK IF A SPECIFIC CONVERSATION WAS REQUESTED
    const { searchParams } = new URL(request.url);

    const conversationId = searchParams.get("id");

    // BUILD OWNER FILTER
    const ownerFilter = user
      ? { user_id: user.id }
      : { guest_session_id: guestSessionId };

    // LOAD SPECIFIC CONVERSATION
    if (conversationId) {
      let conversationQuery = supabaseAdmin
        .from("conversations")
        .select("id, title")
        .eq("id", conversationId);

      conversationQuery = user
        ? conversationQuery.eq("user_id", user.id)
        : conversationQuery.eq("guest_session_id", guestSessionId!);

      const { data: conversation, error: conversationError } =
        await conversationQuery.single();

      if (conversationError || !conversation) {
        return NextResponse.json(
          { error: "Conversation not found." },
          { status: 404 }
        );
      }

      const { data: messages, error: messagesError } =
        await supabaseAdmin
          .from("chat_messages")
          .select("role, content, created_at")
          .eq("conversation_id", conversationId)
          .order("created_at", { ascending: true });

      if (messagesError) {
        throw messagesError;
      }

      return NextResponse.json({
        conversation,
        messages: messages || [],
      });
    }

    // LOAD ALL CONVERSATIONS
    const { data: conversations, error } = await supabaseAdmin
      .from("conversations")
      .select("id, title, created_at, updated_at")
      .match(ownerFilter)
      .order("updated_at", { ascending: false });

    if (error) {
      throw error;
    }

    return NextResponse.json({
      conversations: conversations || [],
    });

  } catch (error) {
    console.error("Conversation API Error:", error);

    return NextResponse.json(
      { error: "Unable to retrieve conversations." },
      { status: 500 }
    );
  }
}