import { render, screen } from "@testing-library/react";
import App from "../../src/client/App";

describe("App", () => {
  it("renders the local workbench surface", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "小红书 AI 发布工作台" })).toBeInTheDocument();
    expect(screen.getByLabelText("一句话主题")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "生成草稿" })).toBeInTheDocument();
  });
});
