export default function App() {
  return (
    <main className="app-shell">
      <section className="workspace">
        <h1>小红书 AI 发布工作台</h1>
        <form className="composer">
          <label htmlFor="topic">一句话主题</label>
          <textarea id="topic" name="topic" placeholder="例如：春天通勤包推荐" rows={4} />
          <button type="button">生成草稿</button>
        </form>
      </section>
    </main>
  );
}
