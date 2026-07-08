from typing import Literal

from copilotkit import CopilotKitState
from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_groq import ChatGroq
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, StateGraph
from langgraph.types import Command

SYSTEM_PROMPT = (
    "You are the ERP Identity Card assistant. When the user asks you to "
    "generate, create, or make an ID card for a new employee, call the "
    "`collectEmployeeDetails` tool to gather and confirm the employee's "
    "details through a human-in-the-loop form. Do not ask for the details "
    "yourself in chat text - always use the tool. Once `collectEmployeeDetails` "
    "returns confirmed details as a JSON string, immediately call the `idCard` "
    "tool, passing the exact same name, age, mobile, department, and employeeId "
    "values, to render the finished card. Never invent employee details."
)


class AgentState(CopilotKitState):
    pass


async def chat_node(state: AgentState, config: RunnableConfig) -> Command[Literal["__end__"]]:
    model = ChatGroq(model="openai/gpt-oss-120b", temperature=0)
    frontend_tools = state.get("copilotkit", {}).get("actions", [])
    model_with_tools = model.bind_tools(frontend_tools)

    messages = [SystemMessage(content=SYSTEM_PROMPT), *state["messages"]]
    response = await model_with_tools.ainvoke(messages, config)

    return Command(goto=END, update={"messages": response})


workflow = StateGraph(AgentState)
workflow.add_node("chat_node", chat_node)
workflow.set_entry_point("chat_node")

graph = workflow.compile(checkpointer=MemorySaver())
