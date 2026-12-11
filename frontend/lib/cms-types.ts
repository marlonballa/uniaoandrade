import type { BlogCluster, BlogPost } from "@/lib/blog";

export type CmsCategory = {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  itemCount: number;
};

export type CmsEvent = {
  id: string;
  slug: string;
  title: string;
  description: string;
  eventDate: string;
  categoryId: string;
  categoryName: string;
  status: "draft" | "published";
  adminPath: string | null;
  updatedAt: string;
};

export type CmsPublication = Omit<BlogPost, "cluster" | "categoryName"> & {
  cluster: BlogCluster;
  categoryId: string;
  categoryName: string;
  status: "draft" | "published";
  updatedAt: string | null;
};

export type CmsAdminData = {
  publicationCategories: CmsCategory[];
  eventCategories: CmsCategory[];
  publications: CmsPublication[];
  events: CmsEvent[];
  blobConfigured: boolean;
};

