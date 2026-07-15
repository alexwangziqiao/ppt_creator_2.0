import re
from dataclasses import asdict, dataclass, field


@dataclass(frozen=True)
class SourceDeck:
    deck_id: str
    title: str
    filename: str
    sha256: str
    import_batch: str
    slide_count: int


@dataclass(frozen=True)
class SourceSlide:
    number: int
    title: str
    shape_count: int
    group_count: int
    picture_count: int
    graphic_frame_count: int
    connector_count: int
    editability: str
    blockers: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class ComponentRecord:
    component_id: str
    name_zh: str
    category: str
    keywords: list[str]
    source: SourceDeck
    source_slide_number: int
    source_slide_title: str
    editability: str
    status: str
    variants: list[str] = field(default_factory=list)
    replaceable_fields: list[str] = field(default_factory=list)

    @staticmethod
    def validate_component_id(value: str) -> None:
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", value):
            raise ValueError("component_id must be lowercase hyphenated text")

    def provenance_label(self) -> str:
        return (
            f"来源：《{self.source.title}》｜{self.source.filename}｜"
            f"第 {self.source_slide_number} 页｜{self.source_slide_title}"
        )

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


@dataclass(frozen=True)
class LibraryManifest:
    version: str
    source_decks: list[SourceDeck]
    components: list[ComponentRecord]
    templates: list[ComponentRecord]

    def to_dict(self) -> dict[str, object]:
        return asdict(self)
