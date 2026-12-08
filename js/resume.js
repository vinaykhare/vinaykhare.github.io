document.addEventListener('DOMContentLoaded', () => {
  const printBtn = document.getElementById('printCvBtn');
  const docxBtn = document.getElementById('downloadDocxBtn');

  if (printBtn) {
    printBtn.addEventListener('click', () => window.print());
  }

  if (docxBtn) {
    docxBtn.addEventListener('click', async () => {
      const originalHtml = docxBtn.innerHTML;
      docxBtn.disabled = true;
      docxBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i> Generating...';
      try {
        await generateResumeDocx();
      } catch (err) {
        console.error('DOCX generation error:', err);
        alert('Could not generate the Word document. Please check the console for details.');
      } finally {
        docxBtn.disabled = false;
        docxBtn.innerHTML = originalHtml;
      }
    });
  }
});

/**
 * Fetches the profile photo from the DOM as a Uint8Array for docx.js ImageRun.
 * Falls back to canvas extraction if fetch fails, or returns null gracefully.
 */
async function loadPhotoBytes(imgEl) {
  if (!imgEl || !imgEl.src) return null;
  try {
    const resp = await fetch(imgEl.src);
    if (resp.ok) {
      return new Uint8Array(await resp.arrayBuffer());
    }
  } catch (_) {
    // Fallback to canvas below
  }

  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          canvas.toBlob(async (blob) => {
            if (!blob) return resolve(null);
            resolve(new Uint8Array(await blob.arrayBuffer()));
          }, 'image/png');
        } catch (_) {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = imgEl.src;
    } catch (_) {
      resolve(null);
    }
  });
}

/**
 * Collapses HTML source newlines/indentation into single spaces.
 */
function cleanText(str) {
  return (str || '').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ');
}

/**
 * Dynamically converts inline DOM nodes (text, <strong>, <span>, <a>) inside a
 * paragraph or list item into docx TextRun objects, preserving bold & colors
 * while trimming outer HTML indentation whitespace.
 */
function domNodeToTextRuns(rootEl, defaults = {}) {
  const { TextRun } = window.docx;
  const rawTokens = [];

  function walk(node, style) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = cleanText(node.nodeValue);
      if (text) {
        rawTokens.push({ text, style: { ...style } });
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const nextStyle = { ...style };
    const tag = node.tagName.toLowerCase();

    if (tag === 'strong' || tag === 'b') {
      nextStyle.bold = true;
    }
    if (node.classList.contains('hl-white')) {
      nextStyle.bold = true;
      nextStyle.color = 'FFFFFF';
    } else if (node.classList.contains('hl-accent')) {
      nextStyle.bold = true;
      nextStyle.color = '9DB4C0';
    } else if (node.classList.contains('bullet-lead')) {
      nextStyle.bold = true;
      nextStyle.color = '1F497D';
    } else if (node.classList.contains('tool-highlight')) {
      nextStyle.bold = true;
      nextStyle.color = '4F81BD';
    } else if (node.classList.contains('inline-bold')) {
      nextStyle.bold = true;
      nextStyle.color = '2B2B2B';
    } else if (node.classList.contains('role-tag')) {
      nextStyle.bold = true;
      nextStyle.color = '3D5A80';
      nextStyle.size = 16; // 8pt
    }

    node.childNodes.forEach((child) => walk(child, nextStyle));
  }

  rootEl.childNodes.forEach((child) => walk(child, defaults));

  // Trim outer HTML indentation whitespace
  while (rawTokens.length > 0 && rawTokens[0].text.trim() === '') {
    rawTokens.shift();
  }
  while (rawTokens.length > 0 && rawTokens[rawTokens.length - 1].text.trim() === '') {
    rawTokens.pop();
  }
  if (rawTokens.length > 0) {
    rawTokens[0].text = rawTokens[0].text.replace(/^ +/, '');
    rawTokens[rawTokens.length - 1].text = rawTokens[rawTokens.length - 1].text.replace(/ +$/, '');
  }

  return rawTokens
    .filter((t) => t.text.length > 0)
    .map(
      (t) =>
        new TextRun({
          text: t.text,
          font: 'Arial',
          size: t.style.size,
          bold: t.style.bold,
          color: t.style.color,
        })
    );
}

/**
 * Generates a native .docx matching Vinay_Kumar_Khare_Resume.docx dynamically
 * from the live #resume-content DOM.
 */
async function generateResumeDocx() {
  if (!window.docx) {
    alert('The Word generator library is still loading. Please try again in a moment.');
    return;
  }

  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    Table,
    TableRow,
    TableCell,
    WidthType,
    BorderStyle,
    ShadingType,
    AlignmentType,
    VerticalAlign,
    ImageRun,
    TableLayoutType,
    LineRuleType,
    convertInchesToTwip,
  } = window.docx;

  const root = document.getElementById('resume-content');
  if (!root) return;

  const NO_BORDER = { style: BorderStyle.NIL, size: 0, color: 'auto' };
  const ALL_NO_BORDERS = {
    top: NO_BORDER,
    bottom: NO_BORDER,
    left: NO_BORDER,
    right: NO_BORDER,
    insideHorizontal: NO_BORDER,
    insideVertical: NO_BORDER,
  };

  // ---------------- 1. HEADER BANNER TABLE ----------------
  const nameText = cleanText(root.querySelector('.candidate-name')?.textContent).trim();
  const titleText = cleanText(root.querySelector('.candidate-title')?.textContent).trim();
  const metaText = cleanText(root.querySelector('.candidate-meta')?.textContent).trim();
  const highlightEls = Array.from(root.querySelectorAll('.highlight-line'));

  const headerParagraphs = [
    new Paragraph({
      spacing: { after: 20, line: 247, lineRule: LineRuleType.AUTO },
      children: [
        new TextRun({
          text: nameText,
          font: 'Arial',
          size: 37, // 18.5pt
          bold: true,
          color: 'FFFFFF',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 40, line: 254, lineRule: LineRuleType.AUTO },
      children: [
        new TextRun({
          text: titleText,
          font: 'Arial',
          size: 19, // 9.5pt
          bold: true,
          color: '9DB4C0',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 90, line: 250, lineRule: LineRuleType.AUTO },
      children: [
        new TextRun({
          text: metaText,
          font: 'Arial',
          size: 15, // 7.5pt
          color: 'CBD5E1',
        }),
      ],
    }),
  ];

  highlightEls.forEach((el, idx) => {
    const isLast = idx === highlightEls.length - 1;
    headerParagraphs.push(
      new Paragraph({
        spacing: { after: isLast ? 0 : 20, line: 259, lineRule: LineRuleType.AUTO },
        children: domNodeToTextRuns(el, { size: 16, bold: false, color: 'EEF2F6' }),
      })
    );
  });

  const photoBytes = await loadPhotoBytes(root.querySelector('#resume-photo'));
  const photoCellParagraph = new Paragraph({
    alignment: AlignmentType.RIGHT,
    spacing: { after: 0, line: 240, lineRule: LineRuleType.AUTO },
    children: photoBytes
      ? [
          new ImageRun({
            data: photoBytes,
            transformation: { width: 113, height: 113 }, // 1.18in x 1.18in at 96 DPI
          }),
        ]
      : [],
  });

  const headerTable = new Table({
    width: { size: 10972, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    borders: ALL_NO_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 8611, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: '1F497D' },
            margins: { top: 135, bottom: 130, left: 200, right: 85 },
            borders: ALL_NO_BORDERS,
            children: headerParagraphs,
          }),
          new TableCell({
            width: { size: 2361, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: '1F497D' },
            margins: { top: 120, bottom: 120, left: 65, right: 160 },
            borders: ALL_NO_BORDERS,
            children: [photoCellParagraph],
          }),
        ],
      }),
    ],
  });

  // Tiny spacer paragraph between header and body tables
  const spacerParagraph = new Paragraph({
    spacing: { before: 0, after: 0, line: 40, lineRule: LineRuleType.EXACT },
    children: [],
  });

  // ---------------- 2. LEFT SIDEBAR CONTENT ----------------
  const sidebarChildren = [];

  function makeSidebarHeading(text, isFirst = false) {
    return new Paragraph({
      spacing: { before: isFirst ? 0 : 140, after: 56, line: 250, lineRule: LineRuleType.AUTO },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 8, space: 3, color: '3D5A80' },
      },
      children: [
        new TextRun({
          text: text.trim().toUpperCase(),
          font: 'Arial',
          size: 18, // 9pt
          bold: true,
          color: '1A2A3A',
        }),
      ],
    });
  }

  // Education
  const eduSection = root.querySelector('[data-section="education"]');
  if (eduSection) {
    sidebarChildren.push(
      makeSidebarHeading(eduSection.querySelector('.sidebar-heading')?.textContent || 'EDUCATION', true)
    );
    const degree = cleanText(eduSection.querySelector('.edu-degree')?.textContent).trim();
    const major = cleanText(eduSection.querySelector('.edu-major')?.textContent).trim();
    const uni = cleanText(eduSection.querySelector('.edu-uni')?.textContent).trim();
    sidebarChildren.push(
      new Paragraph({
        spacing: { before: 10, after: 40, line: 269, lineRule: LineRuleType.AUTO },
        children: [
          new TextRun({ text: degree, font: 'Arial', size: 17, bold: true, color: '1A2A3A' }),
          new TextRun({ text: major, font: 'Arial', size: 16, color: '2B2B2B', break: 1 }),
          new TextRun({ text: uni, font: 'Arial', size: 16, color: '666666', break: 1 }),
        ],
      })
    );
  }

  // Recognitions
  const recSection = root.querySelector('[data-section="recognitions"]');
  if (recSection) {
    sidebarChildren.push(
      makeSidebarHeading(recSection.querySelector('.sidebar-heading')?.textContent || 'RECOGNITIONS')
    );
    recSection.querySelectorAll('.recognition-list li').forEach((li) => {
      const customRuns = [new TextRun({ text: '\u2022 ', font: 'Arial', size: 16, bold: true, color: '3D5A80' })];
      li.childNodes.forEach((node) => {
        if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === 'strong') {
          customRuns.push(
            new TextRun({
              text: cleanText(node.textContent),
              font: 'Arial',
              size: 16,
              bold: true,
              color: '1A2A3A',
            })
          );
        } else if (node.nodeType === Node.TEXT_NODE) {
          const val = cleanText(node.nodeValue);
          if (val.trim()) {
            customRuns.push(
              new TextRun({
                text: val,
                font: 'Arial',
                size: 16,
                color: '444444',
              })
            );
          }
        }
      });
      sidebarChildren.push(
        new Paragraph({
          spacing: { after: 36, line: 259, lineRule: LineRuleType.AUTO },
          indent: { left: 158, hanging: 158 },
          children: customRuns,
        })
      );
    });
  }

  // Core Skills
  const skillsSection = root.querySelector('[data-section="skills"]');
  if (skillsSection) {
    sidebarChildren.push(
      makeSidebarHeading(skillsSection.querySelector('.sidebar-heading')?.textContent || 'CORE SKILLS')
    );
    skillsSection.querySelectorAll('.skill-group').forEach((group) => {
      const label = cleanText(group.querySelector('.skill-label')?.textContent).trim();
      const items = cleanText(group.querySelector('.skill-items')?.textContent).trim();
      sidebarChildren.push(
        new Paragraph({
          spacing: { before: 20, after: 6, line: 252, lineRule: LineRuleType.AUTO },
          children: [new TextRun({ text: label, font: 'Arial', size: 16, bold: true, color: '1A2A3A' })],
        })
      );
      sidebarChildren.push(
        new Paragraph({
          spacing: { after: 46, line: 259, lineRule: LineRuleType.AUTO },
          children: [new TextRun({ text: items, font: 'Arial', size: 16, color: '4B4B4B' })],
        })
      );
    });
  }

  // Open Source & Interests
  const intSection = root.querySelector('[data-section="interests"]');
  if (intSection) {
    sidebarChildren.push(
      makeSidebarHeading(intSection.querySelector('.sidebar-heading')?.textContent || 'OPEN SOURCE & INTERESTS')
    );
    const text = cleanText(intSection.querySelector('.interests-text')?.textContent).trim();
    sidebarChildren.push(
      new Paragraph({
        spacing: { before: 10, after: 0, line: 264, lineRule: LineRuleType.AUTO },
        children: [new TextRun({ text, font: 'Arial', size: 16, color: '4B4B4B' })],
      })
    );
  }

  // ---------------- 3. RIGHT MAIN COLUMN CONTENT ----------------
  const mainChildren = [];

  function makeMainHeading(text, isFirst = false, sizeHalfPt = 19) {
    return new Paragraph({
      spacing: { before: isFirst ? 0 : 110, after: 56, line: 250, lineRule: LineRuleType.AUTO },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 6, space: 3, color: 'DEE2E6' },
      },
      children: [
        new TextRun({
          text: text.trim().toUpperCase(),
          font: 'Arial',
          size: sizeHalfPt,
          bold: true,
          color: '3D5A80',
        }),
      ],
    });
  }

  // Professional Summary
  const summarySection = root.querySelector('[data-section="summary"]');
  if (summarySection) {
    mainChildren.push(
      makeMainHeading(summarySection.querySelector('.main-heading')?.textContent || 'PROFESSIONAL SUMMARY', true, 19)
    );
    mainChildren.push(
      new Paragraph({
        spacing: { before: 10, after: 44, line: 262, lineRule: LineRuleType.AUTO },
        children: [
          new TextRun({
            text: cleanText(summarySection.querySelector('.summary-text')?.textContent).trim(),
            font: 'Arial',
            size: 16,
            color: '2B2B2B',
          }),
        ],
      })
    );
  }

  // Experience Summary nested 3-column table with subtle spacer columns for card gap
  const expSection = root.querySelector('[data-section="experience"]');
  if (expSection) {
    mainChildren.push(
      makeMainHeading(expSection.querySelector('.main-heading')?.textContent || 'EXPERIENCE SUMMARY', false, 19)
    );
    const cards = Array.from(expSection.querySelectorAll('.exp-card'));
    if (cards.length > 0) {
      const cardBorder = { style: BorderStyle.SINGLE, size: 4, color: 'DCE3EA' };
      const gapW = 100;
      const totalGap = gapW * (cards.length - 1);
      const colW = Math.floor((7204 - totalGap) / cards.length);
      const rowCells = [];

      cards.forEach((card, idx) => {
        const company = cleanText(card.querySelector('.exp-company')?.textContent).trim();
        const period = cleanText(card.querySelector('.exp-period')?.textContent).trim();
        const role = cleanText(card.querySelector('.exp-role')?.textContent).trim();

        rowCells.push(
          new TableCell({
            width: { size: colW, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
            margins: { top: 44, bottom: 44, left: 80, right: 70 },
            borders: {
              top: cardBorder,
              bottom: cardBorder,
              left: cardBorder,
              right: cardBorder,
            },
            children: [
              new Paragraph({
                spacing: { after: 0, line: 259, lineRule: LineRuleType.AUTO },
                children: [
                  new TextRun({ text: company, font: 'Arial', size: 18, bold: true, color: '1A2A3A' }),
                  new TextRun({ text: period, font: 'Arial', size: 16, bold: true, color: '3D5A80', break: 1 }),
                  new TextRun({ text: role, font: 'Arial', size: 16, color: '3C3C3C', break: 1 }),
                ],
              }),
            ],
          })
        );

        if (idx < cards.length - 1) {
          rowCells.push(
            new TableCell({
              width: { size: gapW, type: WidthType.DXA },
              borders: ALL_NO_BORDERS,
              children: [new Paragraph({ spacing: { after: 0 }, children: [] })],
            })
          );
        }
      });

      const expTable = new Table({
        width: { size: 7204, type: WidthType.DXA },
        alignment: AlignmentType.CENTER,
        layout: TableLayoutType.FIXED,
        borders: ALL_NO_BORDERS,
        rows: [new TableRow({ children: rowCells })],
      });
      mainChildren.push(expTable);
    }
  }

  // Helper for square-bullet project items
  function buildProjectBulletParagraph(li, spacingAfter = 28) {
    const runs = [
      new TextRun({ text: '\u25AA ', font: 'Arial', size: 16, bold: true, color: '1F497D' }),
      ...domNodeToTextRuns(li, { size: 16, bold: false, color: '2B2B2B' }),
    ];
    return new Paragraph({
      spacing: { after: spacingAfter, line: 257, lineRule: LineRuleType.AUTO },
      indent: { left: 187, hanging: 187 },
      children: runs,
    });
  }

  // Key Project Expertise
  const projectsSection = root.querySelector('[data-section="projects"]');
  if (projectsSection) {
    mainChildren.push(
      makeMainHeading(projectsSection.querySelector('.main-heading')?.textContent || 'KEY PROJECT EXPERTISE', false, 19)
    );

    projectsSection.querySelectorAll('.project-group').forEach((group, gIdx) => {
      const orgTitle = cleanText(group.querySelector('.project-org')?.textContent).trim();
      if (orgTitle) {
        mainChildren.push(
          new Paragraph({
            spacing: { before: gIdx === 0 ? 0 : 60, after: 18, line: 254, lineRule: LineRuleType.AUTO },
            children: [
              new TextRun({ text: orgTitle, font: 'Arial', size: 18, bold: true, color: '1A2A3A' }),
            ],
          })
        );
      }

      const subBlocks = group.querySelectorAll('.project-sub');
      if (subBlocks.length > 0) {
        subBlocks.forEach((sub) => {
          const subtitleEl = sub.querySelector('.subtitle-text');
          if (subtitleEl) {
            mainChildren.push(
              new Paragraph({
                spacing: { before: 20, after: 20, line: 254, lineRule: LineRuleType.AUTO },
                indent: { left: 260, hanging: 200 },
                children: [
                  new TextRun({ text: '\u2713  ', font: 'Arial', size: 18, bold: true, color: '1A2A3A' }),
                  ...domNodeToTextRuns(subtitleEl, { size: 18, bold: true, color: '1A2A3A' }),
                ],
              })
            );
          }
          const bullets = Array.from(sub.querySelectorAll('.project-bullets li'));
          bullets.forEach((li, idx) => {
            mainChildren.push(buildProjectBulletParagraph(li, idx === bullets.length - 1 ? 36 : 28));
          });
        });
      } else {
        const bullets = Array.from(group.querySelectorAll('.project-bullets li'));
        bullets.forEach((li, idx) => {
          mainChildren.push(buildProjectBulletParagraph(li, idx === bullets.length - 1 ? 20 : 14));
        });
      }
    });
  }

  // Selected Open-Source & Front-End Projects
  const osSection = root.querySelector('[data-section="opensource"]');
  if (osSection) {
    mainChildren.push(
      makeMainHeading(
        osSection.querySelector('.main-heading')?.textContent || 'SELECTED OPEN-SOURCE & FRONT-END PROJECTS (GITHUB)',
        false,
        18
      )
    );
    const bullets = Array.from(osSection.querySelectorAll('.project-bullets li'));
    bullets.forEach((li, idx) => {
      mainChildren.push(buildProjectBulletParagraph(li, idx === bullets.length - 1 ? 0 : 24));
    });
  }

  // ---------------- 4. TWO-COLUMN MAIN TABLE ----------------
  const mainTable = new Table({
    width: { size: 10968, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    borders: ALL_NO_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 2467, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, fill: 'F4F7F9' },
            margins: { top: 110, bottom: 105, left: 145, right: 135 },
            borders: {
              top: NO_BORDER,
              bottom: NO_BORDER,
              left: NO_BORDER,
              right: { style: BorderStyle.SINGLE, size: 6, color: 'E1E8ED' },
            },
            children: sidebarChildren,
          }),
          new TableCell({
            width: { size: 8501, type: WidthType.DXA },
            margins: { top: 110, bottom: 105, left: 155, right: 85 },
            borders: ALL_NO_BORDERS,
            children: mainChildren,
          }),
        ],
      }),
    ],
  });

  // ---------------- 5. ASSEMBLE & DOWNLOAD .DOCX ----------------
  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: 'Arial',
            size: 16, // 8pt
            color: '2B2B2B',
          },
          paragraph: {
            spacing: { before: 0, after: 0, line: 257, lineRule: LineRuleType.AUTO },
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: convertInchesToTwip(8.5),
              height: convertInchesToTwip(11),
            },
            margin: {
              top: convertInchesToTwip(0.33),
              bottom: convertInchesToTwip(0.33),
              left: convertInchesToTwip(0.44),
              right: convertInchesToTwip(0.44),
              header: convertInchesToTwip(0.5),
              footer: convertInchesToTwip(0.5),
            },
          },
        },
        children: [headerTable, spacerParagraph, mainTable],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Vinay_Kumar_Khare_Resume.docx';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}