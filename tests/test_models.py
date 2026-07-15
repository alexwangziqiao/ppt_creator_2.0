from ppt_components.models import ComponentRecord, SourceDeck


def test_component_record_renders_full_provenance_label():
    source = SourceDeck(
        deck_id="data-consumption-growth-v0-3",
        title="数据消费驱动业务增长——数智化产品赋能全行业务实践",
        filename="数据消费驱动业务增长-数智化产品赋能全行业务实践-v0.3.pptx",
        sha256="a" * 64,
        import_batch="2026-07-15",
        slide_count=77,
    )
    component = ComponentRecord(
        component_id="relation-dual-flywheel-001",
        name_zh="双飞轮运营体系",
        category="architecture",
        keywords=["双飞轮", "运营体系"],
        source=source,
        source_slide_number=13,
        source_slide_title="全面打造数字化产品运营体系",
        editability="native-editable",
        status="selected",
    )
    assert component.provenance_label() == (
        "来源：《数据消费驱动业务增长——数智化产品赋能全行业务实践》｜"
        "数据消费驱动业务增长-数智化产品赋能全行业务实践-v0.3.pptx｜"
        "第 13 页｜全面打造数字化产品运营体系"
    )


def test_component_id_rejects_uppercase_and_underscores():
    try:
        ComponentRecord.validate_component_id("Relation_Bad_001")
    except ValueError as error:
        assert "lowercase hyphenated" in str(error)
    else:
        raise AssertionError("invalid component id was accepted")
