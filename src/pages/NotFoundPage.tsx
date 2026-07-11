import { Link } from "react-router-dom";
import { FileQuestion } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
      <FileQuestion className="w-16 h-16 text-muted-foreground mb-4" />
      <h1 className="text-2xl font-semibold mb-2">页面未找到</h1>
      <p className="text-muted-foreground mb-6 max-w-md">
        您访问的页面不存在或已被移除。请检查 URL 或返回首页。
      </p>
      <Link to="/" className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2">
        返回首页
      </Link>
    </div>
  );
}
