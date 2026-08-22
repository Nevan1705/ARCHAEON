from pydantic import BaseModel, Field
from typing import List, Dict, Optional, Any
from datetime import datetime

class RepositoryCreate(BaseModel):
    path: str = Field(..., description="Absolute local path to the repository")

class RepositoryResponse(BaseModel):
    id: int
    name: str
    path: str
    status: str
    file_count: int
    languages: Dict[str, int]
    configuration_files: List[str]
    test_directories: List[str]
    created_at: datetime
    error_message: Optional[str] = None

    class Config:
        from_attributes = True

class RepositoryTreeNode(BaseModel):
    name: str
    path: str
    is_dir: bool
    size: int = 0
    children: Optional[List["RepositoryTreeNode"]] = None

# Support recursive validation for tree nodes
RepositoryTreeNode.model_rebuild()

class FileAnalysisDetails(BaseModel):
    imports: List[str] = Field(default_factory=list)
    functions: List[str] = Field(default_factory=list)
    classes: List[str] = Field(default_factory=list)
    exports: List[str] = Field(default_factory=list)
    lines_of_code: int = 0
    entry_point_score: int = 0  # score indicating likelihood of being an entry point
