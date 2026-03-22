use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct RefinePromptInput {
    pub draft: String,
    #[serde(rename = "scheduleName")]
    pub schedule_name: Option<String>,
    #[serde(rename = "scheduleFrequency")]
    pub schedule_frequency: Option<String>,
}

#[derive(Serialize)]
pub struct RefinedPrompt {
    pub prompt: String,
    pub suggestions: Vec<String>,
}

/// Refine a schedule prompt draft into a well-structured prompt
#[tauri::command]
pub async fn refine_schedule_prompt(input: RefinePromptInput) -> RefinedPrompt {
    let draft = input.draft.trim();
    let schedule_name = input.schedule_name.unwrap_or_else(|| "스케줄".to_string());
    let frequency = input.schedule_frequency.unwrap_or_else(|| "매일".to_string());

    // Extract key information from the draft
    let mut refined = String::new();
    let mut suggestions: Vec<String> = Vec::new();

    // Check for common patterns and extract intent
    let draft_lower = draft.to_lowercase();

    // Build context-aware prompt
    if draft_lower.contains("리마인더") || draft_lower.contains("reminder") || draft_lower.contains("알림") {
        refined.push_str(&format!(
            "📋 **{} 리마인더**\n\n",
            schedule_name
        ));
        refined.push_str(&format!("시각: {}\n\n", frequency));

        // Extract what to remind about
        if draft_lower.contains("회의") || draft_lower.contains("미팅") || draft_lower.contains("meeting") {
            refined.push_str("다가오는 회의를 상기시켜주세요. ");
            suggestions.push("회의실이나 참석자 정보를 추가하면 더 구체적인 리마인더가 됩니다.".to_string());
        } else if draft_lower.contains("보고서") || draft_lower.contains("report") {
            refined.push_str("보고서 작성 마감 시간을 알려주세요. ");
            suggestions.push("보고서의 종류나 담당자를 명시하면 좋습니다.".to_string());
        } else if draft_lower.contains("체크") || draft_lower.contains("점검") || draft_lower.contains("check") {
            refined.push_str("정기 점검 항목을 확인해주세요. ");
        }
    } else if draft_lower.contains("실행") || draft_lower.contains("run") || draft_lower.contains("작업") || draft_lower.contains("수행") {
        refined.push_str(&format!(
            "⚡ **{} 작업 실행**\n\n",
            schedule_name
        ));
        refined.push_str(&format!("주기: {}\n\n", frequency));

        // Extract what task to perform
        if draft_lower.contains("백업") || draft_lower.contains("backup") {
            refined.push_str("시스템 백업을 수행해주세요. ");
            refined.push_str("백업 완료 후 결과를 요약해서 보고해주세요.");
            suggestions.push("백업 대상이나 저장 위치를 지정하면 더 정확한 실행이 가능합니다.".to_string());
        } else if draft_lower.contains("분석") || draft_lower.contains("analyze") || draft_lower.contains("리포트") {
            refined.push_str("데이터를 분석하고 인사이트를 도출해주세요. ");
            refined.push_str("분석 결과를 요약해서 보고서 형태로 정리해주세요.");
            suggestions.push("분석할 데이터 소스나 기간을 명시하면 좋습니다.".to_string());
        } else if draft_lower.contains("정리") || draft_lower.contains("cleanup") || draft_lower.contains("청소") {
            refined.push_str("시스템 정리 작업을 수행해주세요. ");
            refined.push_str("작업 전후 상태를 비교해서 결과를 보고해주세요.");
        } else {
            refined.push_str("지정된 작업을 수행해주세요. ");
            refined.push_str("완료 후 결과를 요약해서 알려주세요.");
        }
    } else if draft_lower.contains("요약") || draft_lower.contains("summary") || draft_lower.contains("정리") {
        refined.push_str(&format!(
            "📝 **{} 요약**\n\n",
            schedule_name
        ));
        refined.push_str(&format!("주기: {}\n\n", frequency));

        if draft_lower.contains("뉴스") || draft_lower.contains("news") {
            refined.push_str("최신 뉴스와 업데이트를 요약해주세요. ");
            refined.push_str("중요한 소식을 카테고리별로 분류해서 정리해주세요.");
            suggestions.push("관심 분야나 키워드를 지정하면 맞춤 요약이 가능합니다.".to_string());
        } else if draft_lower.contains("이슈") || draft_lower.contains("issue") || draft_lower.contains("현황") {
            refined.push_str("현재 진행 중인 이슈들의 현황을 정리해주세요. ");
            refined.push_str("각 이슈의 상태와 다음 단계를 명확히 표시해주세요.");
            suggestions.push("특정 프로젝트나 담당자의 이슈만 필터링할 수 있습니다.".to_string());
        } else {
            refined.push_str("지정된 항목들을 요약 정리해주세요. ");
            refined.push_str("핵심 내용을 불렛 포인트로 정리하고, 필요시 인사이트를 추가해주세요.");
        }
    } else if draft_lower.contains("모니터링") || draft_lower.contains("monitor") || draft_lower.contains("감시") || draft_lower.contains("확인") {
        refined.push_str(&format!(
            "🔍 **{} 모니터링**\n\n",
            schedule_name
        ));
        refined.push_str(&format!("주기: {}\n\n", frequency));

        refined.push_str("지정된 항목을 모니터링하고 상태를 보고해주세요. ");
        refined.push_str("이상 징후가 발견되면 즉시 알려주세요.");
        suggestions.push("모니터링할 구체적인 지표나 임계값을 설정하면 더 효과적입니다.".to_string());
    } else {
        // Generic refinement
        refined.push_str(&format!(
            "📅 **{}**\n\n",
            schedule_name
        ));
        refined.push_str(&format!("주기: {}\n\n", frequency));

        // Try to structure the draft
        if draft.len() < 20 {
            refined.push_str(&draft);
            refined.push_str("\n\n위 작업을 수행하고 결과를 보고해주세요.");
            suggestions.push("더 구체적인 작업 내용을 추가하면 더 정확한 실행이 가능합니다.".to_string());
        } else {
            // Use the original draft but add structure
            refined.push_str("**작업 내용:**\n");
            refined.push_str(&draft);
            refined.push_str("\n\n**요청사항:**\n");
            refined.push_str("위 작업을 성실히 수행하고, 완료 후 결과를 요약해서 보고해주세요.");
        }
    }

    // Add general suggestions if none were added
    if suggestions.is_empty() {
        suggestions.push("작업의 구체적인 목표를 명시하면 더 좋은 결과를 얻을 수 있습니다.".to_string());
    }

    RefinedPrompt {
        prompt: refined,
        suggestions,
    }
}
