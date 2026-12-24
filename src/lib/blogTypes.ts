// Blog post shape for public pages. Content lives in the database
// (blog_posts); extracted from the retired static blogData registry
// in cutover stage 4b (24 Dec 2026).
export interface BlogPost {
  id?: number;
  slug: string;
  title: string;
  excerpt: string;
  date?: string;
  published_date?: string;
  created_at?: string;
  updated_at?: string;
  readTime?: string;
  author: string;
  category: "recruitment" | "tech" | string;
  category_display?: string;
  content: string;
  body?: string;
  meta_description?: string;
  cover_image?: string;
}
