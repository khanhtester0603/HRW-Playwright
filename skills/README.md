# Skills

Thư mục lưu trữ và phát triển các skill của dự án HRW-Playwright.

Mỗi skill nằm trong một thư mục riêng, đặt tên bằng chữ thường và dấu gạch nối.

```text
skills/
└── <ten-skill>/
    ├── SKILL.md
    ├── references/  # Tài liệu tham khảo, nếu cần
    └── scripts/     # Script hỗ trợ, nếu cần
```

Trong `SKILL.md`, ghi tên skill, khi nào nên dùng, đầu vào cần có và các bước thực hiện. Đặt tài liệu và script đi kèm trong cùng thư mục với skill sử dụng chúng.

## Danh sách skill

| Skill | Dùng khi |
| --- | --- |
| [`create-account-test`](create-account-test/SKILL.md) | Tạo đơn vị, vị trí công việc, nhân viên test AITEST trên staging zuizui.io |
| [`log-bug`](log-bug/SKILL.md) | Tổng hợp lỗi sau vòng test Playwright, duyệt bằng chứng và ghi bug cho DEV trên production SCF bằng BOTQC sau khi QC duyệt |

Claude Code chỉ tự nạp skill trong `.claude/skills/`. Để dùng skill của dự án như lệnh
`/<ten-skill>`, tạo liên kết: `ln -s ../../skills/<ten-skill> .claude/skills/<ten-skill>`.
