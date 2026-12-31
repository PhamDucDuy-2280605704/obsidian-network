import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ScrollReveal } from "@/components/site/scroll-reveal";
import { HeroStage } from "@/components/site/hero-stage";
import { FeatureIcon } from "@/components/site/feature-icon";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";

const features = [
  {
    number: "01",
    icon: "workspace" as const,
    title: "Workspace có cấu trúc",
    description:
      "Tạo và quản lý các không gian làm việc riêng biệt. Mỗi workspace có thông tin, thành viên và phạm vi truy cập của chính nó.",
  },
  {
    number: "02",
    icon: "shield" as const,
    title: "Vai trò minh bạch",
    description:
      "Phân biệt Owner, Member và Viewer. Quyền được xác định theo nhiệm vụ, không dựa vào những lựa chọn tùy ý từ giao diện.",
  },
  {
    number: "03",
    icon: "bell" as const,
    title: "Thông báo đúng ngữ cảnh",
    description:
      "Theo dõi lời mời, thay đổi thành viên, quyền truy cập và các cảnh báo tài khoản trong một trung tâm thông báo.",
  },
  {
    number: "04",
    icon: "layers" as const,
    title: "Quản trị có kiểm soát",
    description:
      "Tách quản trị nền tảng khỏi quyền sở hữu workspace, đồng thời định hướng lưu vết các thao tác quản trị quan trọng.",
  },
];

const workflow = [
  {
    number: "01",
    title: "Thiết lập không gian",
    description: "Tạo workspace riêng cho một nhóm hoặc phạm vi cộng tác cụ thể.",
  },
  {
    number: "02",
    title: "Mời đúng thành viên",
    description: "Gửi lời mời theo email và xác định vai trò phù hợp với trách nhiệm.",
  },
  {
    number: "03",
    title: "Duy trì quyền rõ ràng",
    description: "Theo dõi thay đổi thành viên, lời mời và hoạt động quản trị cần thiết.",
  },
];

async function HomeContent() {
  await connection();

  // Người đã đăng nhập vẫn xem được trang chủ (header hiển thị lối vào Workspace thay cho Đăng nhập/Tạo tài khoản).
  let authenticated = false;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      if (supabase) {
        const { data: { user }, error } = await supabase.auth.getUser();
        authenticated = !error && Boolean(user);
      }
    } catch {
      // Keep the public landing page available if local Auth is temporarily unreachable.
    }
  }

  return (
    <>
      <SiteHeader authenticated={authenticated} />
      <ScrollReveal />
      <main tabIndex={-1} id="main-content">
        <section className="hero-section" id="overview">
          <div className="hero-grid-pattern" aria-hidden="true" />
          <div className="container hero-layout">
            <div className="hero-copy">
              <span className="eyebrow"><i aria-hidden="true" /> WORKSPACE MANAGEMENT PLATFORM</span>
              <h1>
                Không gian làm việc.
                <span> Rõ ràng trong từng quyền hạn.</span>
              </h1>
              <p className="hero-description">
                OBSIDIAN NETWORK được xây dựng để tổ chức workspace, thành viên và quyền truy cập
                trong một hệ thống thống nhất — mạch lạc cho người dùng, có kiểm soát cho quản trị.
              </p>
              <div className="hero-actions">
                <Link className="button button--light" href="/register">
                  Tạo tài khoản <span aria-hidden="true">↗</span>
                </Link>
                <a className="button button--outline" href="#workspaces">
                  Tìm hiểu nền tảng <span aria-hidden="true">↓</span>
                </a>
              </div>
              <div className="hero-note">
                <span className="hero-note-line" aria-hidden="true" />
                <span>Đơn giản trong trải nghiệm. Chặt chẽ trong cấu trúc.</span>
              </div>
            </div>

            <HeroStage label="Minh họa cấu trúc giao diện workspace">
              <div className="visual-orbit visual-orbit--one" aria-hidden="true" />
              <div className="visual-orbit visual-orbit--two" aria-hidden="true" />
              <div className="workspace-window">
                <div className="window-topbar">
                  <div className="window-dots" aria-hidden="true"><i /><i /><i /></div>
                  <span>OBSIDIAN / WORKSPACE</span>
                  <span className="window-topbar-mark">ON</span>
                </div>
                <div className="window-content">
                  <aside className="window-sidebar" aria-hidden="true">
                    <div className="sidebar-emblem">O</div>
                    <span className="sidebar-line sidebar-line--active" />
                    <span className="sidebar-line" />
                    <span className="sidebar-line" />
                    <span className="sidebar-divider" />
                    <span className="sidebar-line sidebar-line--short" />
                    <span className="sidebar-line sidebar-line--short" />
                  </aside>
                  <div className="window-main">
                    <div className="window-breadcrumb">WORKSPACE <span>/</span> MEMBERS</div>
                    <div className="window-heading-row">
                      <div>
                        <span className="window-kicker">WORKSPACE CỦA BẠN</span>
                        <div className="window-title">Quản lý thành viên</div>
                      </div>
                      <span className="window-owner-label">OWNER VIEW</span>
                    </div>
                    <div className="window-panel">
                      <div className="window-panel-heading">
                        <span>Thành viên trong workspace này</span>
                        <span className="panel-count">MEMBERS</span>
                      </div>
                      <div className="member-toolbar">
                        <span className="member-context">Quản lý quyền truy cập của nhóm</span>
                        <span className="member-invite">+ Mời thành viên</span>
                      </div>
                      <div className="role-row">
                        <span className="role-avatar role-avatar--gold">Y</span>
                        <span className="role-copy"><b>Bạn</b><small>Chủ sở hữu workspace</small></span>
                        <span className="role-badge">OWNER</span>
                        <span className="member-row-action member-row-action--locked">CHỦ SỞ HỮU</span>
                      </div>
                      <div className="role-row">
                        <span className="role-avatar role-avatar--blue">A</span>
                        <span className="role-copy"><b>Thành viên điều phối</b><small>Hỗ trợ công việc trong nhóm</small></span>
                        <span className="role-badge">MEMBER</span>
                        <span className="member-row-action">GỠ</span>
                      </div>
                      <div className="role-row">
                        <span className="role-avatar role-avatar--slate">M</span>
                        <span className="role-copy"><b>Thành viên</b><small>Tham gia workspace</small></span>
                        <span className="role-badge">MEMBER</span>
                        <span className="member-row-action">GỠ</span>
                      </div>
                      <div className="role-row">
                        <span className="role-avatar role-avatar--muted">V</span>
                        <span className="role-copy"><b>Người xem</b><small>Chỉ xem nội dung được chia sẻ</small></span>
                        <span className="role-badge">VIEWER</span>
                        <span className="member-row-action">GỠ</span>
                      </div>
                    </div>
                    <div className="window-footnote">
                      <span className="footnote-glyph" aria-hidden="true">◇</span>
                      <span>Minh họa Owner: mời hoặc gỡ chỉ trong workspace hiện tại</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="visual-caption"><span>01</span> A CLEARER WAY TO WORK TOGETHER</div>
            </HeroStage>
          </div>
          <div className="container hero-bottomline">
            <span>THIẾT KẾ THEO NGUYÊN TẮC</span>
            <div><span>RÕ RÀNG</span><i /> <span>PHÂN QUYỀN</span><i /> <span>CÓ KIỂM SOÁT</span></div>
          </div>
        </section>

        <section className="intro-section section-pad" id="workspaces">
          <div className="container">
            <div className="section-heading intro-heading">
              <div>
                <span className="eyebrow eyebrow--dark">01 / NỀN TẢNG</span>
                <h2>Một hệ thống.<br /><em>Nhiều không gian riêng.</em></h2>
              </div>
              <p>
                Khi nhóm phát triển, cấu trúc và quyền truy cập cần rõ ràng ngay từ đầu.
                OBSIDIAN NETWORK tập trung vào những thành phần cốt lõi để workspace dễ quản lý
                và dễ hiểu hơn.
              </p>
            </div>

            <div className="feature-grid">
              {features.map((feature) => (
                <article className="feature-card" key={feature.number}>
                  <div className="feature-card-top">
                    <FeatureIcon name={feature.icon} />
                    <span>{feature.number}</span>
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                  <span className="feature-rule" aria-hidden="true" />
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="principles-section section-pad" id="principles">
          <div className="container principles-layout">
            <div className="principles-copy">
              <span className="eyebrow">02 / NGUYÊN TẮC THIẾT KẾ</span>
              <h2>Quyền hạn không nên là điều phải đoán.</h2>
              <p>
                Nền tảng đang được xây dựng theo hướng kiểm tra quyền ở phía server và bảo vệ
                dữ liệu ở tầng cơ sở dữ liệu. Vai trò hiển thị trên giao diện không thay thế
                việc xác thực quyền thực tế.
              </p>
              <a className="text-link text-link--light" href="#workflow">Xem cách vận hành <span aria-hidden="true">→</span></a>
            </div>
            <div className="principles-list">
              <article>
                <span className="principle-index">A</span>
                <div><h3>Ranh giới dữ liệu</h3><p>Mỗi workspace có phạm vi truy cập riêng, không mặc định chia sẻ dữ liệu chéo.</p></div>
              </article>
              <article>
                <span className="principle-index">B</span>
                <div><h3>Phân quyền theo vai trò</h3><p>Quyền nền tảng và quyền trong workspace được tách biệt về mặt nghiệp vụ.</p></div>
              </article>
              <article>
                <span className="principle-index">C</span>
                <div><h3>Lưu vết thao tác quan trọng</h3><p>Audit log và security events được thiết kế cho các hoạt động quản trị phù hợp.</p></div>
              </article>
            </div>
          </div>
        </section>

        <section className="workflow-section section-pad" id="workflow">
          <div className="container">
            <div className="section-heading workflow-heading">
              <div>
                <span className="eyebrow eyebrow--dark">03 / QUY TRÌNH</span>
                <h2>Từ thiết lập đến<br /><em>vận hành có trật tự.</em></h2>
              </div>
              <p>
                Các luồng chính được chia theo từng nhiệm vụ để người dùng không phải xử lý
                mọi thứ trên cùng một màn hình.
              </p>
            </div>
            <div className="workflow-grid">
              {workflow.map((step) => (
                <article className="workflow-card" key={step.number}>
                  <span className="workflow-number">{step.number}</span>
                  <span className="workflow-arrow" aria-hidden="true">↗</span>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="closing-section">
          <div className="container closing-panel">
            <div className="closing-mark" aria-hidden="true"><span /><span /><span /></div>
            <div>
              <span className="eyebrow">OBSIDIAN NETWORK</span>
              <h2>Bắt đầu với một cấu trúc rõ ràng.</h2>
              <p>Sau khi đăng nhập, bạn sẽ được đưa thẳng tới khu vực Workspace để tạo không gian làm việc đầu tiên.</p>
            </div>
            <Link className="button button--light" href="/register">Bắt đầu ngay <span aria-hidden="true">↗</span></Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<main tabIndex={-1} id="main-content" className="account-page"><div className="container account-card" role="status">Đang mở OBSIDIAN NETWORK...</div></main>}>
      <HomeContent />
    </Suspense>
  );
}
