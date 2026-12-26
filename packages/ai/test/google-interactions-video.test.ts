import { describe, expect, it } from "vitest";
import { stream } from "../src/api/google-interactions.ts";
import { GOOGLE_AI_ULTRA_MODELS } from "../src/providers/google-ai-ultra.models.ts";
import type { FetchFunction, Message, Model } from "../src/types.ts";
import { normalizeContext } from "../src/utils/transcript.ts";

const base: Model<"google-interactions"> = GOOGLE_AI_ULTRA_MODELS["gemini-4-hydrogen"];
const videoModel: Model<"google-interactions"> = { ...base, input: ["text", "image", "video"] };
const textModel: Model<"google-interactions"> = { ...base, input: ["text"] };

const messages: Message[] = [
	{
		role: "user",
		content: [
			{ type: "text", text: "Describe this" },
			{ type: "video", data: "dXNlcg==", mimeType: "video/mp4" },
		],
		timestamp: 0,
	},
	{
		role: "assistant",
		content: [{ type: "toolCall", id: "call_1", name: "read", arguments: { path: "clip.mp4" } }],
		api: base.api,
		provider: base.provider,
		model: base.id,
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "toolUse",
		timestamp: 1,
	},
	{
		role: "toolResult",
		toolCallId: "call_1",
		toolName: "read",
		content: [
			{ type: "text", text: "Read video file" },
			{ type: "video", data: "dG9vbA==", mimeType: "video/mp4" },
		],
		isError: false,
		timestamp: 2,
	},
];

async function sentInput(model: Model<"google-interactions">): Promise<unknown> {
	let body: { input?: unknown } = {};
	const fetch: FetchFunction = async (_url, init) => {
		body = JSON.parse(String(init?.body));
		return new Response("", { status: 500 });
	};
	await stream(model, normalizeContext({ messages }), {
		headers: { Authorization: "Bearer token" },
		fetch,
		maxRetries: 0,
	}).result();
	return body.input;
}

describe("google-interactions video input", () => {
	it("sends user and tool result videos as video content", async () => {
		expect(await sentInput(videoModel)).toMatchObject([
			{
				type: "user_input",
				content: [
					{ type: "text", text: "Describe this" },
					{ type: "video", mime_type: "video/mp4", data: "dXNlcg==" },
				],
			},
			{ type: "thought" },
			{ type: "function_call", id: "call_1" },
			{
				type: "function_result",
				call_id: "call_1",
				result: [
					{ type: "text", text: "Read video file" },
					{ type: "video", mime_type: "video/mp4", data: "dG9vbA==" },
				],
			},
		]);
	});

	it("replaces videos with a note for models without video input", async () => {
		const input = JSON.stringify(await sentInput(textModel));
		expect(input).toContain("(video omitted: model does not support videos)");
		expect(input).toContain("(tool video omitted: model does not support videos)");
		expect(input).not.toContain("dXNlcg==");
		expect(input).not.toContain("dG9vbA==");
	});
});
