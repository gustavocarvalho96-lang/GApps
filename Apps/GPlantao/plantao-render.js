function renderNav(containerId, items, selectedId, emptyText) {
  var node = el(containerId);
  if (!node) return;
  node.innerHTML = "";
  if (!items.length) {
    var empty = div("empty-note");
    empty.textContent = emptyText || "Nenhum item.";
    node.appendChild(empty);
    return;
  }
  for (var i = 0; i < items.length; i += 1) {
    (function (item) {
      var b = textButton("", "nav-btn" + (item.id === selectedId ? " active" : ""), function () {
        selectProtocol(item.id);
      });
      var title = document.createElement("span");
      title.className = "nav-title";
      title.textContent = item.title;
      b.appendChild(title);
      node.appendChild(b);
      if (containerId === "quickList" && item.id === "protocolos") {
        var children = getProtocols().filter(function (child) { return child.parentGroup === item.id; });
        var expanded = selectedId === item.id || children.some(function (child) { return child.id === selectedId; });
        b.setAttribute("aria-expanded", String(expanded));
        if (expanded) {
          var group = div("protocol-nav-children");
          children.forEach(function (child) {
            group.appendChild(textButton(child.title, "nav-btn" + (child.id === selectedId ? " active" : ""), function () { selectProtocol(child.id); }));
          });
          node.appendChild(group);
        }
      }
    })(items[i]);
  }
}

function createClearTemplateButton(protocol) {
  var clearTemplateButton = textButton("×", "text-btn template-clear-button", function () {
    if (protocol.clinicalTemplate) {
      resetClinicalForm(protocol);
      render();
      return;
    }
    state.editableText = getInitialText(protocol);
    state.labInput = "";
    state.labOutput = "";
    state.labSource = "auto";
    state.labDetectedSource = "";
    if (protocol.id === "anamnese") {
      state.anamneseVitals = { pa: "", fc: "", fr: "", sato2: "" };
      state.allergies = [];
      state.allergyMenuOpen = false;
      saveAllergies();
    }
    if (protocol.id === "reavaliacao") {
      state.reavaliacaoVitals = { pa: "", fc: "", fr: "", sato2: "" };
      clearReavaliacaoDraft();
    }
    saveAnamneseDraft("Anamnese salva");
    saveInternacaoDraft();
    render();
  });
  clearTemplateButton.title = "Limpar template";
  clearTemplateButton.setAttribute("aria-label", "Limpar template");
  return clearTemplateButton;
}

function renderOptions(protocol, parent, headerActions) {
  if (isEditable(protocol.id)) {

    if (protocol.genderedTemplate) {
      var genderControl = div("anamnese-gender-control");
      genderControl.setAttribute("role", "group");
      genderControl.setAttribute("aria-label", "Gênero da anamnese");
      [
        { value: "masculino", label: "Masculino", initial: "M" },
        { value: "feminino", label: "Feminino", initial: "F" }
      ].forEach(function (option) {
        var selected = state.anamneseGender === option.value;
        var button = textButton(
          option.initial,
          "text-btn gender-toggle" + (selected ? " active" : ""),
          function () {
            setAnamneseGender(option.value);
          }
        );
        button.title = option.label;
        button.setAttribute("aria-label", option.label);
        button.setAttribute("aria-pressed", String(selected));
        genderControl.appendChild(button);
      });
      headerActions.appendChild(genderControl);
    }

    if (protocol.snippets && protocol.snippets.standardExam) {
      var otoOroBlock = div("section toggle-block");
      var anamneseButtons = div("row");
      var snippets = protocol.snippets || {};
      var standardExam = snippets.standardExam && snippets.standardExam.text;
      var psychSnippets = snippets.psych || [];
      anamneseButtons.appendChild(
        textButton(
          "Sinais vitais",
          "text-btn" + (state.openGroups.anamneseVitals ? " active" : ""),
          function () {
            state.openGroups.anamneseVitals = !state.openGroups.anamneseVitals;
            render();
          }
        )
      );
      var physicalExamButton = textButton(
        "Exame físico",
        "text-btn" + (state.openGroups.physicalExam ? " active" : ""),
        function () {
          state.openGroups.physicalExam = !state.openGroups.physicalExam;
          render();
        }
      );
      physicalExamButton.setAttribute(
        "aria-expanded",
        String(Boolean(state.openGroups.physicalExam))
      );
      anamneseButtons.prepend(physicalExamButton);
      anamneseButtons.appendChild(
        textButton("Scores", "text-btn" + (state.openGroups.scores ? " active" : ""), function () {
          state.openGroups.scores = !state.openGroups.scores;
          render();
        })
      );
      var hsvpControl = div("row hsvp-control");
      var hsvpButton = textButton(
        "HSVP",
        "text-btn hsvp-toggle" + (state.openGroups.hsvp ? " active" : ""),
        function () {
          state.openGroups.hsvp = !state.openGroups.hsvp;
          if (!state.openGroups.hsvp) state.openGroups.atestado = false;
          render();
        }
      );
      hsvpButton.setAttribute("aria-expanded", String(Boolean(state.openGroups.hsvp)));
      hsvpButton.setAttribute("aria-controls", "hsvpOptions");
      hsvpControl.appendChild(hsvpButton);
      var hsvpOptions = div("row" + (state.openGroups.hsvp ? "" : " hidden"));
      hsvpOptions.id = "hsvpOptions";
      hsvpControl.appendChild(hsvpOptions);
      headerActions.appendChild(hsvpControl);
      var atestadoControl = div("allergy-control anamnese-atestado-control");
      atestadoControl.appendChild(
        textButton(
          "Atestado",
          "text-btn atestado-toggle" +
            ((state.editableText || "").indexOf("Atestado medico:") >= 0 ? " active" : ""),
          function () {
            state.openGroups.atestado = !state.openGroups.atestado;
            render();
          }
        )
      );
      var atestadoMenu = div(
        "allergy-menu atestado-menu" + (state.openGroups.atestado ? "" : " hidden")
      );
      ANAMNESE_ATTESTATION_OPTIONS.forEach(function (option) {
        atestadoMenu.appendChild(
          textButton(option.label, "allergy-option", function () {
            updateAnamneseAttestationInTemplate(option.text);
            state.openGroups.atestado = false;
            render();
          })
        );
      });
      if ((state.editableText || "").indexOf("Atestado medico:") >= 0) {
        atestadoMenu.appendChild(
          textButton("Remover atestado", "allergy-option allergy-clear", function () {
            updateAnamneseAttestationInTemplate("");
            state.openGroups.atestado = false;
            render();
          })
        );
      }
      atestadoControl.appendChild(atestadoMenu);
      hsvpOptions.appendChild(atestadoControl);
      hsvpOptions.appendChild(
        textButton(
          "Pré Tramal",
          "text-btn pre-med-toggle" +
            ((state.editableText || "").indexOf(ANAMNESE_PRE_MED_TRAMAL_TEXT) >= 0
              ? " active"
              : ""),
          function () {
            updateAnamnesePreMedicationInTemplate();
            showToast("Pre medicacao inserida");
            render();
          }
        )
      );
      otoOroBlock.appendChild(anamneseButtons);
      if (state.openGroups.physicalExam) {
        var examCategories = [
          {
            label: "Otoscopia",
            items: (snippets.otoOro || []).filter(function (item) {
              return item[0].indexOf("Otoscopia") === 0;
            })
          },
          {
            label: "Oroscopia",
            items: (snippets.otoOro || []).filter(function (item) {
              return item[0].indexOf("Oroscopia") === 0;
            })
          },
          { label: "Psiquiatria", items: psychSnippets }
        ];
        var examTabs = div("row");
        examTabs.appendChild(
          textButton(
            (snippets.standardExam && snippets.standardExam.label) || "Padrão",
            "text-btn" +
              (standardExam && (state.editableText || "").indexOf(standardExam) >= 0
                ? " active"
                : ""),
            function () {
              toggleAnamneseExam(standardExam);
            }
          )
        );

        examCategories.forEach(function (category) {
          var expanded = state.openGroups.physicalExamSection === category.label;
          var categoryButton = textButton(
            category.label,
            "text-btn" + (expanded ? " active" : ""),
            function () {
              state.openGroups.physicalExamSection = expanded ? "" : category.label;
              render();
            }
          );
          categoryButton.setAttribute("aria-expanded", String(expanded));
          examTabs.appendChild(categoryButton);
        });
        otoOroBlock.appendChild(examTabs);
        examCategories.forEach(function (category) {
          if (state.openGroups.physicalExamSection !== category.label) return;
          var examRow = div("row");
          category.items.forEach(function (item) {
            examRow.appendChild(
              textButton(
                item[0],
                "text-btn" + ((state.editableText || "").indexOf(item[1]) >= 0 ? " active" : ""),
                function () {
                  toggleAnamneseExam(item[1]);
                }
              )
            );
          });
          otoOroBlock.appendChild(examRow);
        });
      }
      if (state.openGroups.anamneseVitals) {
        renderAnamneseVitals(otoOroBlock);
      }
      parent.appendChild(otoOroBlock);
    }
  }

  if (Array.isArray(protocol.snippets)) {
    var admin = div("section row");
    (protocol.snippets || []).forEach(function (item) {
      admin.appendChild(
        dotButton(item[0], function () {
          state.editableText = item[1];
          render();
        })
      );
    });
    parent.appendChild(admin);
  }

  if (protocol.antibioticOptions) {
    var row = div("section row");
    protocol.antibioticOptions.forEach(function (opt, index) {
      row.appendChild(
        dotButton(
          opt.label,
          function () {
            state.selectedAntibiotic = index;
            render();
          },
          index === state.selectedAntibiotic
        )
      );
    });
    parent.appendChild(row);
  }
  if (protocol.options && protocol.options.length) {
    var row2 = div("section row");
    protocol.options.forEach(function (opt, index) {
      row2.appendChild(
        dotButton(
          opt.label,
          function () {
            state.selectedOption = index;
            render();
          },
          index === state.selectedOption
        )
      );
    });
    parent.appendChild(row2);
  }
  if (protocol.orientationOptions && protocol.orientationOptions.length) {
    var orientationRow = div("section row");
    protocol.orientationOptions.forEach(function (opt, index) {
      orientationRow.appendChild(
        dotButton(
          opt.label,
          function () {
            state.selectedOrientationOption = index;
            render();
          },
          index === state.selectedOrientationOption
        )
      );
    });
    parent.appendChild(orientationRow);
  }
  if (protocol.referralTemplates) {
    var refs = div("section stack");
    var r1 = div("row");
    protocol.referralTemplates.forEach(function (template, index) {
      r1.appendChild(
        dotButton(
          template.label,
          function () {
            state.selectedReferral = index;
            state.editableText = buildReferralText(template, state.referralMode);
            render();
          },
          index === state.selectedReferral
        )
      );
    });
    var r2 = div("row");
    [
      ["Acompanhamento de condição crônica", "ambulatorial"],
      ["Investigação ambulatorial", "investigacao"],
      ["Reavaliação após atendimento no PS", "reavaliacao"]
    ].forEach(function (item) {
      r2.appendChild(
        dotButton(
          item[0],
          function () {
            state.referralMode = item[1];
            state.editableText = updateReferralPurpose(state.editableText, state.referralMode);
            render();
          },
          item[1] === state.referralMode
        )
      );
    });
    refs.appendChild(r1);
    refs.appendChild(r2);
    parent.appendChild(refs);
  }
  (protocol.addOns || []).forEach(function (addOn) {
    var row = div("section row");
    row.appendChild(
      textButton(
        state[addOn.stateKey] ? addOn.removeLabel : addOn.addLabel,
        "text-btn" + (state[addOn.stateKey] ? " active" : ""),
        function () {
          state[addOn.stateKey] = !state[addOn.stateKey];
          render();
        }
      )
    );
    parent.appendChild(row);
  });
  var currentPrescription = getOriginalPrescription(protocol);
  var hasStandaloneDipirona = /dipirona/i.test(
    currentPrescription.replace(/Escopolamina \+ dipirona/gi, "")
  );
  if (!isEditable(protocol.id) && (hasStandaloneDipirona || state.useParacetamolAlt)) {
    var troca = div("section row");
    troca.appendChild(
      textButton(
        state.useParacetamolAlt ? "Voltar para dipirona" : "Alergia a dipirona",
        "text-btn" + (state.useParacetamolAlt ? " active" : ""),
        function () {
          state.useParacetamolAlt = !state.useParacetamolAlt;
          render();
        }
      )
    );
    parent.appendChild(troca);
  }
  if (
    !isEditable(protocol.id) &&
    (/escopolamina \+ dipirona/i.test(currentPrescription) || state.useEscopolaminaParacetamolAlt)
  ) {
    var trocaEscopolamina = div("section row");
    trocaEscopolamina.appendChild(
      textButton(
        state.useEscopolaminaParacetamolAlt
          ? "Voltar para escopolamina + dipirona"
          : "Alergia a dipirona",
        "text-btn" + (state.useEscopolaminaParacetamolAlt ? " active" : ""),
        function () {
          state.useEscopolaminaParacetamolAlt = !state.useEscopolaminaParacetamolAlt;
          render();
        }
      )
    );
    parent.appendChild(trocaEscopolamina);
  }
}

function renderCollapsibleSections(protocol, body) {
  var sections = protocol.collapsibleSections || [];
  if (!sections.length) return;
  var box = div("stack free-groups");
  var tabs = div("free-topic-row");
  var content = div("free-topic-content");
  sections.forEach(function (section) {
    var key = section.key;
    tabs.appendChild(
      textButton(
        section.label,
        "text-btn free-topic-btn" + (state.openGroups[key] ? " active" : ""),
        function () {
          state.openGroups[key] = !state.openGroups[key];
          render();
        }
      )
    );
    if (state.openGroups[key]) {
      var row = div("row");
      (section.items || []).forEach(function (item) {
        row.appendChild(
          dotButton(item[0], function () {
            addTextToEditable(item[0], item[1]);
          })
        );
      });
      content.appendChild(row);
    }
  });
  box.appendChild(tabs);
  if (content.children.length) box.appendChild(content);
  body.appendChild(box);
}

function renderAnamneseVitals(parent) {
  var panel = div("panel stack reavaliacao-vitals-panel anamnese-vitals-panel");
  var title = div("panel-title");
  title.textContent = "Preencher sinais vitais";
  panel.appendChild(title);

  var grid = div("vitals-grid");
  [
    { key: "pa", label: "PA", placeholder: "120x80" },
    { key: "fc", label: "FC", placeholder: "80" },
    { key: "fr", label: "FR", placeholder: "18" },
    { key: "sato2", label: "SATO2", placeholder: "98" }
  ].forEach(function (field) {
    var wrap = document.createElement("label");
    wrap.className = "vital-field";
    var text = document.createElement("span");
    text.textContent = field.label;
    var input = document.createElement("input");
    input.type = "text";
    input.inputMode = field.key === "pa" ? "text" : "numeric";
    if (field.key === "pa") input.maxLength = 7;
    input.placeholder = field.placeholder;
    input.value = (state.anamneseVitals && state.anamneseVitals[field.key]) || "";
    input.oninput = function () {
      if (!state.anamneseVitals) state.anamneseVitals = { pa: "", fc: "", fr: "", sato2: "" };
      var value = input.value.trim();
      if (field.key === "pa") {
        value = normalizeReavaliacaoPa(value);
        input.value = value;
      }
      state.anamneseVitals[field.key] = value;
      saveAnamneseDraft("Anamnese salva");
    };
    input.onblur = function () {
      if (field.key !== "pa") return;
      var normalized = normalizeReavaliacaoPa(input.value);
      if (normalized === input.value) return;
      input.value = normalized;
      state.anamneseVitals.pa = normalized;
      saveAnamneseDraft("Anamnese salva");
    };
    wrap.appendChild(text);
    wrap.appendChild(input);
    grid.appendChild(wrap);
  });
  panel.appendChild(grid);
  var actions = div("row");
  actions.appendChild(
    textButton("Preencher", "text-btn vitals-fill-button", function () {
      var paInput = panel.querySelector("input");
      if (paInput) {
        state.anamneseVitals.pa = normalizeReavaliacaoPa(paInput.value);
        paInput.value = state.anamneseVitals.pa;
      }
      updateAnamneseVitalsInTemplate();
      var editor = document.querySelector("textarea.anamnese-editor");
      if (editor) editor.value = state.editableText;
      showToast("Sinais vitais preenchidos");
    })
  );
  panel.appendChild(actions);
  parent.appendChild(panel);
}

function renderReavaliacaoVitals(body) {
  var panel = div("panel stack reavaliacao-vitals-panel");
  var header = div("reavaliacao-panel-head");
  var titleWrap = div("");
  var title = div("panel-title");
  title.textContent = "Sinais vitais";
  titleWrap.appendChild(title);
  header.appendChild(titleWrap);
  panel.appendChild(header);

  var grid = div("vitals-grid");
  [
    { key: "pa", label: "PA", placeholder: "120x80" },
    { key: "fc", label: "FC", placeholder: "80" },
    { key: "fr", label: "FR", placeholder: "18" },
    { key: "sato2", label: "SATO2", placeholder: "98" }
  ].forEach(function (field) {
    var wrap = document.createElement("label");
    wrap.className = "vital-field";
    var text = document.createElement("span");
    text.textContent = field.label;
    var input = document.createElement("input");
    input.type = "text";
    input.inputMode = field.key === "pa" ? "text" : "numeric";
    if (field.key === "pa") input.maxLength = 7;
    input.placeholder = field.placeholder;
    input.value = (state.reavaliacaoVitals && state.reavaliacaoVitals[field.key]) || "";
    input.oninput = function () {
      if (!state.reavaliacaoVitals) state.reavaliacaoVitals = { pa: "", fc: "", fr: "", sato2: "" };
      var value = input.value.trim();
      if (field.key === "pa") {
        value = normalizeReavaliacaoPa(value);
        input.value = value;
      }
      state.reavaliacaoVitals[field.key] = value;
      updateReavaliacaoVitalsInTemplate();
      var editor = document.querySelector("textarea.template-editor");
      if (editor) editor.value = state.editableText;
    };
    input.onblur = function () {
      if (field.key !== "pa") return;
      var normalized = normalizeReavaliacaoPa(input.value);
      if (normalized === input.value) return;
      input.value = normalized;
      state.reavaliacaoVitals.pa = normalized;
      updateReavaliacaoVitalsInTemplate();
      var editor = document.querySelector("textarea.template-editor");
      if (editor) editor.value = state.editableText;
    };
    wrap.appendChild(text);
    wrap.appendChild(input);
    grid.appendChild(wrap);
  });
  panel.appendChild(grid);
  body.appendChild(panel);
}

function renderHighRiskReavaliacao(body) {
  var panel = div("panel stack high-risk-panel");
  var header = div("reavaliacao-panel-head");
  var titleWrap = div("high-risk-title-wrap");
  var title = div("panel-title");
  title.textContent = "Medicação de alto risco";
  var description = div("high-risk-description");
  description.textContent = "Registro de reavaliação após analgesia opioide";
  titleWrap.appendChild(title);
  titleWrap.appendChild(description);
  header.appendChild(titleWrap);
  var highRiskToggle = textButton(
    state.openGroups.highRisk ? "Ocultar opções" : "Selecionar medicação",
    "text-btn high-risk-toggle" + (state.openGroups.highRisk ? " active" : ""),
    function () {
      state.openGroups.highRisk = !state.openGroups.highRisk;
      render();
    }
  );
  highRiskToggle.setAttribute("aria-expanded", String(Boolean(state.openGroups.highRisk)));
  header.appendChild(highRiskToggle);
  panel.appendChild(header);

  if (state.openGroups.highRisk) {
    var row = div("row high-risk-options");
    HIGH_RISK_MEDICATION_OPTIONS.forEach(function (option) {
      row.appendChild(
        textButton(option.label, "text-btn high-risk-medication-btn", function () {
          updateHighRiskReavaliacao(option);
          state.openGroups.highRisk = false;
          showToast("Reavaliacao de alto risco inserida");
          render();
        })
      );
    });
    if ((state.editableText || "").indexOf("medicacao de alto risco") >= 0) {
      row.appendChild(
        textButton("Remover alto risco", "text-btn danger-btn", function () {
          updateHighRiskReavaliacao(null);
          state.openGroups.highRisk = false;
          showToast("Reavaliacao removida");
          render();
        })
      );
    }
    panel.appendChild(row);
  }
  body.appendChild(panel);
}

function renderEditable(protocol, body, headerActions) {
  if (protocol.clinicalTemplate) {
    renderClinicalForm(protocol, body, headerActions);
    return;
  }
  if (protocol.freeGroupsEnabled) renderFreeGroups(body);
  if (protocol.collapsibleSections) renderCollapsibleSections(protocol, body);
  if (protocol.id === "reavaliacao") renderReavaliacaoVitals(body);
  if (protocol.id === "reavaliacao" && state.openGroups.hsvpReavaliacao)
    renderHighRiskReavaliacao(body);
  if (protocol.labTranscription) {
    var lab = div("panel stack reavaliacao-lab-panel");
    var header = div("reavaliacao-panel-head");
    var titleWrap = div("");
    var label = div("panel-title");
    label.textContent = "Exames laboratoriais";
    titleWrap.appendChild(label);
    var sourceRow = div("row lab-source-row");
    (protocol.labSources || []).forEach(function (source) {
      var hiddenClass = " manual-source-hidden";
      sourceRow.appendChild(
        textButton(
          source.label,
          "text-btn lab-source-btn " +
            source.className +
            hiddenClass +
            (state.labSource === source.source ? " active" : ""),
          function () {
            transcribeCurrentLabs(input, source.source);
            saveReavaliacaoDraft();
            showToast("Transcrito: " + labSourceLabel());
            render();
          }
        )
      );
    });
    header.appendChild(titleWrap);
    header.appendChild(sourceRow);
    var input = document.createElement("textarea");
    input.className = "small lab-input";
    input.rows = 1;
    input.setAttribute("aria-label", "Texto do exame laboratorial");
    input.placeholder = "Cole aqui o texto do exame";
    input.value = state.labInput || "";
    input.oninput = function () {
      state.labInput = input.value;
      if (!state.labInput.trim()) {
        state.labOutput = "";
        state.labDetectedSource = "";
        output.textContent = "";
        sourceBadge.textContent =
          "Origem: " + (state.labSource === "auto" ? "aguardando detecção" : labSourceLabel());
        saveReavaliacaoDraft();
        return;
      }
      transcribeCurrentLabs(input, state.labSource);
      output.textContent = state.labOutput;
      sourceBadge.textContent = "Origem: " + (state.labDetectedSource || labSourceLabel());
      saveReavaliacaoDraft();
    };
    input.onkeydown = function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        transcribeCurrentLabs(input);
        saveReavaliacaoDraft();
        showToast("Transcrito: " + labSourceLabel());
        render();
      }
    };
    var output = document.createElement("pre");
    output.className = "lab-output";
    output.textContent = state.labOutput || "";
    var sourceBadge = div("lab-detected-source");
    sourceBadge.textContent =
      "Origem: " +
      (state.labDetectedSource ||
        (state.labSource === "auto" ? "aguardando detecção" : labSourceLabel()));
    var actions = div("row");
    actions.appendChild(
      textButton("Copiar resultado", "text-btn primary-btn", function () {
        transcribeCurrentLabs(input);
        saveReavaliacaoDraft();
        copyText(state.labOutput);
        render();
      })
    );
    actions.appendChild(
      textButton("Inserir no template", "text-btn", function () {
        state.labInput = input.value;
        insertLabOutputIntoReavaliacao();
        render();
      })
    );
    actions.appendChild(
      textButton("Limpar exames", "text-btn", function () {
        state.labInput = "";
        state.labOutput = "";
        state.labDetectedSource = "";
        saveReavaliacaoDraft();
        render();
      })
    );
    lab.appendChild(header);
    lab.appendChild(input);
    lab.appendChild(actions);
    var preview = div("lab-preview");
    var previewTitle = div("panel-title");
    previewTitle.textContent = "Transcricao pronta";
    preview.appendChild(previewTitle);
    preview.appendChild(sourceBadge);
    preview.appendChild(output);
    lab.appendChild(preview);
    body.appendChild(lab);
  }
  var area = document.createElement("textarea");
  area.className = protocol.labTranscription
    ? "template-editor"
    : protocol.id === "anamnese"
      ? "anamnese-editor"
      : "";
  area.value = state.editableText;
  area.oninput = function () {
    if (protocol.id === "anamnese" && area.value.indexOf("/") >= 0) {
      var cursorStart = area.selectionStart;
      var cursorEnd = area.selectionEnd;
      area.value = area.value.replace(/(?:mcg|µg|mg|g|mL|UI|U)\s*\/\s*(?:mL|L|dose|g|mg)\b|\//gi, function (value) {
        return value === "/" ? "|" : value;
      });
      area.setSelectionRange(cursorStart, cursorEnd);
    }
    state.editableText = area.value;
    if (protocol.id === "anamnese") syncInlineAllergies(area);
    saveAnamneseDraft("Anamnese salva");
    saveReavaliacaoDraft();
    saveInternacaoDraft();
    if (protocol.clinicalTemplate) saveClinicalDraft(protocol);
  };
  if (protocol.id === "anamnese") {
    mountInlineAllergies(area, body);
    mountInlineAp(area);
    mountInlineMuc(area);
    if (typeof mountHmaAi === "function") mountHmaAi(area, body, headerActions);
  } else {
    body.appendChild(area);
  }
}

function renderAtestaditeEditor(protocol, body) {
  if (!Object.keys(state.atestaditeTexts || {}).length) {
    state.atestaditeTexts = getAtestaditeInitialTexts(protocol);
  }
  (protocol.atestaditeSections || []).forEach(function (section) {
    var panel = div("panel stack atestadite-block");
    var head = div("atestadite-block-head");
    var title = div("panel-title");
    title.textContent = section.label;
    head.appendChild(title);
    if (section.copySeparate) {
      head.appendChild(
        textButton("Copiar " + section.label.toLowerCase(), "text-btn", function () {
          copyText(getAtestaditeSectionText(section));
        })
      );
    }
    var area = document.createElement("textarea");
    area.className =
      "atestadite-editor" + (section.key === "anamnese" ? " atestadite-anamnese-editor" : "");
    area.value = state.atestaditeTexts[section.key] || "";
    area.oninput = function () {
      state.atestaditeTexts[section.key] = area.value;
    };
    panel.appendChild(head);
    panel.appendChild(area);
    body.appendChild(panel);
  });
}

function renderProtocol(protocol) {
  var content = el("content");
  content.innerHTML = "";
  if (!protocol) return;
  if (protocol.id === "protocolos") {
    renderClinicalProtocolHub(content);
    return;
  }
  if (isEditable(protocol.id) && protocol.id !== "internacao" && state.editableText === "")
    state.editableText = getInitialText(protocol);

  var card = div("card");
  var header = div("header");
  var titleBox = div("");
  var h = document.createElement("h1");
  h.textContent = protocol.title;
  titleBox.appendChild(h);
  var actions = div("header-actions");
  if (isEditable(protocol.id)) actions.appendChild(createClearTemplateButton(protocol));
  var headerLeft = div("header-left");
  headerLeft.appendChild(titleBox);
  headerLeft.appendChild(actions);
  header.appendChild(headerLeft);
  card.appendChild(header);
  renderOptions(protocol, card, actions);
  if (protocol.id === "reavaliacao") {
    var hsvpButton = textButton(
      "HSVP",
      "text-btn hsvp-toggle" + (state.openGroups.hsvpReavaliacao ? " active" : ""),
      function () {
        state.openGroups.hsvpReavaliacao = !state.openGroups.hsvpReavaliacao;
        render();
      }
    );
    hsvpButton.setAttribute("aria-expanded", String(Boolean(state.openGroups.hsvpReavaliacao)));
    actions.appendChild(hsvpButton);
  }
  actions.appendChild(
    textButton("Copiar", "text-btn copy-all-button", function () {
      copyProtocolText(protocol);
    })
  );

  var body = div("body stack");
  if (protocol.atestaditeSections) {
    renderAtestaditeEditor(protocol, body);
  } else if (isEditable(protocol.id)) {
    renderEditable(protocol, body, actions);
  } else {
    var panel = div("panel");
    var t = div("panel-title");
    t.textContent = "Receita";
    var pre = document.createElement("pre");
    var sus = getSusPrescription(protocol);
    pre.textContent = sus ? sus.text || "Receita SUS pendente de revisão." : getOriginalPrescription(protocol);
    panel.appendChild(t);
    panel.appendChild(pre);
    if (sus && sus.review.length) {
      var review = document.createElement("details");
      var summary = document.createElement("summary");
      summary.textContent = "Alterações e itens para revisar (" + sus.review.length + ")";
      review.appendChild(summary);
      var list = document.createElement("ul");
      sus.review.forEach(function (item) {
        var li = document.createElement("li");
        li.textContent = item.text;
        if (item.href) {
          var source = document.createElement("a");
          source.href = item.href;
          source.target = "_blank";
          source.rel = "noopener noreferrer";
          source.textContent = "Fonte";
          li.append(" ", source);
        }
        list.appendChild(li);
      });
      review.appendChild(list);
      panel.appendChild(review);
    }
    body.appendChild(panel);
    var orientation = getOrientation(protocol);
    if (orientation) {
      var orient = div("panel");
      var ot = div("panel-title");
      ot.textContent = "Orientacoes";
      var op = document.createElement("pre");
      op.textContent = orientation;
      orient.appendChild(ot);
      orient.appendChild(op);
      body.appendChild(orient);
    }
  }
  card.appendChild(body);
  content.appendChild(card);
}

function renderScoreSidebar() {
  var app = document.querySelector(".app");
  var sidebar = el("scoreSidebar");
  var content = el("scorePanelContent");
  if (!sidebar || !content) return;
  content.innerHTML = "";
  var shouldShow = !!state.openGroups.scores;
  sidebar.classList.toggle("hidden", !shouldShow);
  if (app) app.classList.toggle("scores-open", shouldShow);
  if (shouldShow) renderScorePanel(content);
}

function renderAtestaditeSidebar(items) {
  var app = document.querySelector(".app");
  var sidebar = el("atestaditeSidebar");
  var body = el("atestaditeMenuBody");
  var visibilityToggle = el("atestaditeSidebarToggle");
  if (!sidebar || !body) return;
  sidebar.classList.toggle("hidden", !state.atestaditeSidebarVisible);
  if (app) app.classList.toggle("atestadite-hidden", !state.atestaditeSidebarVisible);
  if (visibilityToggle) {
    visibilityToggle.textContent = "Atestadite";
    visibilityToggle.setAttribute(
      "aria-expanded",
      state.atestaditeSidebarVisible ? "true" : "false"
    );
    visibilityToggle.onclick = function () {
      state.atestaditeSidebarVisible = !state.atestaditeSidebarVisible;
      render();
    };
  }
  body.innerHTML = "";
  var list = document.createElement("div");
  list.id = "atestaditeList";
  body.appendChild(list);
  renderNav("atestaditeList", items, state.selectedId, "Nenhum modelo.");
}

function render() {
  var severePatientToggle = el("severePatientToggle");
  if (severePatientToggle) {
    severePatientToggle.setAttribute("aria-pressed", String(Boolean(state.severePatient)));
    severePatientToggle.title = state.severePatient
      ? "Desativar edição de dosagem e horários dos medicamentos"
      : "Habilitar dosagem e horários dos medicamentos";
  }
  var lists = filtered();
  var protocol = currentProtocol();
  if (protocol) state.selectedId = protocol.id;
  renderNav("quickList", lists.quick, state.selectedId, "Nenhuma acao rapida.");
  renderAtestaditeSidebar(lists.atestadite);
  renderNav("recipeList", lists.recipes, state.selectedId, "Nenhuma receita encontrada.");
  renderScoreSidebar();
  renderProtocol(protocol);
  renderAllergyControls();
}
