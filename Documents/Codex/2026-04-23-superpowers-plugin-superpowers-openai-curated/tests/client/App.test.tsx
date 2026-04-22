import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "../../src/client/App";

describe("App", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/generate") {
          return new Response(
            JSON.stringify({
              titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
              body: "正文内容",
              hashtags: ["通勤", "包包推荐"],
              coverIdeas: ["封面建议"],
              factChecks: ["确认价格"],
              template: "auto"
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url === "/api/drafts" && init?.method === "POST") {
          return new Response(
            JSON.stringify({
              id: "draft_1",
              topic: "春天通勤包推荐",
              template: "auto",
              selectedTitle: "标题1",
              titleOptions: ["标题1", "标题2", "标题3", "标题4", "标题5"],
              body: "正文内容",
              hashtags: ["通勤", "包包推荐"],
              coverIdeas: ["封面建议"],
              factChecks: ["确认价格"],
              imagePaths: [],
              status: "draft",
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            }),
            { status: 201, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url === "/api/drafts") {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { "Content-Type": "application/json" }
          });
        }
        return new Response(JSON.stringify({ error: "Unexpected request" }), { status: 500 });
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("generates and saves a draft", async () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText("一句话主题"), {
      target: { value: "春天通勤包推荐" }
    });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));

    expect(await screen.findByText("标题1")).toBeInTheDocument();
    expect(screen.getByDisplayValue("正文内容")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "保存草稿" }));

    await waitFor(() => {
      expect(screen.getByText("草稿已保存")).toBeInTheDocument();
    });
  });
});
