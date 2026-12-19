import { handleStats } from "./api/stats.mjs";
import { handleBcarrotInsights } from "./api/bcarrot-insights.mjs";

import {
  handleDashboardSession
} from "./api/dashboard-session.mjs";

import {
  handleDashboardData
} from "./api/dashboard-data.mjs";

import {
  handleDashboardLogin
} from "./api/dashboard-login.mjs";

import {
  handleEarnTasks
} from "./api/earn-tasks.mjs";

import {
  handleBlogAdminAuth
} from "./api/blog-admin-auth.mjs";

import {
  handleBlogAdminArticles
} from "./api/blog-admin-articles.mjs";

import {
  handleBlogAdminKnowledge
} from "./api/blog-admin-knowledge.mjs";

import {
  handleBlogAdminPublish
} from "./api/blog-admin-publish.mjs";

import {
  handleBlogAdminManage
} from "./api/blog-admin-manage.mjs";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Public BCARROT read-only Solana analytics.
    if (url.pathname === "/api/bcarrot-insights") return handleBcarrotInsights(request, ctx);

    // APXN public statistics API.
    if (url.pathname === "/api/stats") {
      return handleStats(request, env);
    }

    // APXN dashboard logout.
    if (
      url.pathname === "/api/dashboard-session"
    ) {
      return handleDashboardSession(request, env);
    }

    // APXN dashboard data.
    if (
      url.pathname === "/api/dashboard-data"
    ) {
      return handleDashboardData(request, env);
    }

    // APXN dashboard Telegram login.
    if (
      url.pathname === "/api/dashboard-login"
    ) {
      // Fail closed unless the registered redirect URI belongs
      // to the host that received this request. Never silently
      // send a preview-domain login callback to apxn.network.
      const expectedRedirectUri =
        `${url.origin}/api/dashboard-login`;

      const configuredRedirectUri =
        env.TELEGRAM_REDIRECT_URI ||
        (url.hostname === "apxn.network"
          ? "https://apxn.network/api/dashboard-login"
          : "");

      if (
        configuredRedirectUri !== expectedRedirectUri ||
        !env.TELEGRAM_CLIENT_ID ||
        !env.TELEGRAM_CLIENT_SECRET
      ) {
        return new Response(
          JSON.stringify({
            error: "PREVIEW_LOGIN_NOT_CONFIGURED"
          }),
          {
            status: 503,
            headers: {
              "Content-Type":
                "application/json; charset=utf-8",
              "Cache-Control": "no-store"
            }
          }
        );
      }

      return handleDashboardLogin(request, env);
    }

    // APXN earning tasks.
    if (
      url.pathname === "/api/earn-tasks"
    ) {
      return handleEarnTasks(request, env);
    }

    // APXN blog administrator authentication.
    if (
      url.pathname === "/api/blog-admin-auth"
    ) {
      return handleBlogAdminAuth(request, env);
    }

    // Authenticated blog article list.
    if (
      url.pathname === "/api/blog-admin-articles"
    ) {
      return handleBlogAdminArticles(request, env);
    }

    // APXN blog knowledge bank.
    if (
      url.pathname === "/api/blog-admin-knowledge"
    ) {
      return handleBlogAdminKnowledge(request, env);
    }

    // APXN blog article publishing.
    if (
      url.pathname === "/api/blog-admin-publish"
    ) {
      return handleBlogAdminPublish(request, env);
    }

    // APXN blog article creation, editing, images and deletion.
    // This endpoint is protected by the existing admin session
    // and the Cloudflare management adapter.
    if (
      url.pathname === "/api/blog-admin-manage"
    ) {
      return handleBlogAdminManage(request, env);
    }

    // Remaining API endpoints are not migrated yet.
    if (
      url.pathname === "/api" ||
      url.pathname.startsWith("/api/")
    ) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "APXN API migration is not complete."
        }),
        {
          status: 503,
          headers: {
            "Content-Type":
              "application/json; charset=utf-8",
            "Cache-Control": "no-store"
          }
        }
      );
    }

    // Serve the prepared public website assets.
    return env.ASSETS.fetch(request);
  }
};


