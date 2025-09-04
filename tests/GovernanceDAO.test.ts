import { describe, expect, it, vi, beforeEach } from "vitest";

interface ClarityResponse<T> {
  ok: boolean;
  value: T | number;
}

interface Proposal {
  proposer: string;
  description: string;
  target: string;
  amount: number;
  startBlock: number;
  endBlock: number;
  forVotes: number;
  againstVotes: number;
  executed: boolean;
  passed: boolean;
}

interface Vote {
  voteAmount: number;
  direction: boolean;
}

interface ContractState {
  admin: string;
  totalSupply: number;
  proposalCounter: number;
  balances: Map<string, number>;
  proposals: Map<number, Proposal>;
  votes: Map<string, Vote>;
  blockHeight: number;
}

class GovernanceDAOMock {
  private state: ContractState = {
    admin: "deployer",
    totalSupply: 0,
    proposalCounter: 0,
    balances: new Map(),
    proposals: new Map(),
    votes: new Map(),
    blockHeight: 1000,
  };

  private ERR_UNAUTHORIZED = 100;
  private ERR_PROPOSAL_EXISTS = 101;
  private ERR_NO_PROPOSAL = 102;
  private ERR_VOTING_ENDED = 103;
  private ERR_VOTING_ACTIVE = 104;
  private ERR_INSUFFICIENT_BALANCE = 105;
  private ERR_ALREADY_VOTED = 106;
  private ERR_INVALID_AMOUNT = 107;
  private ERR_QUORUM_NOT_MET = 108;
  private ERR_TIMELOCK_NOT_MET = 109;
  private ERR_INVALID_INPUT = 110;
  private MIN_PROPOSAL_THRESHOLD = 1000;
  private VOTING_PERIOD = 1440;
  private QUORUM_PERCENT = 20;
  private TIMELOCK_PERIOD = 720;
  private ZERO_PRINCIPAL = "SP000000000000000000002Q6VF78";

  setBlockHeight(height: number) {
    this.state.blockHeight = height;
  }

  mintTokens(caller: string, recipient: string, amount: number): ClarityResponse<boolean> {
    if (caller !== this.state.admin) return { ok: false, value: this.ERR_UNAUTHORIZED };
    if (recipient === this.ZERO_PRINCIPAL) return { ok: false, value: this.ERR_INVALID_INPUT };
    if (amount <= 0) return { ok: false, value: this.ERR_INVALID_AMOUNT };
    const balance = this.state.balances.get(recipient) ?? 0;
    this.state.balances.set(recipient, balance + amount);
    this.state.totalSupply += amount;
    return { ok: true, value: true };
  }

  createProposal(caller: string, description: string, target: string, amount: number): ClarityResponse<number> {
    const balance = this.state.balances.get(caller) ?? 0;
    const proposalId = this.state.proposalCounter + 1;
    const currentBlock = this.state.blockHeight;
    if (balance < this.MIN_PROPOSAL_THRESHOLD) return { ok: false, value: this.ERR_INSUFFICIENT_BALANCE };
    if (description.length > 500) return { ok: false, value: this.ERR_INVALID_INPUT };
    if (amount <= 0) return { ok: false, value: this.ERR_INVALID_AMOUNT };
    if (target === this.ZERO_PRINCIPAL) return { ok: false, value: this.ERR_INVALID_INPUT };
    if (this.state.proposals.has(proposalId)) return { ok: false, value: this.ERR_PROPOSAL_EXISTS };
    this.state.proposals.set(proposalId, {
      proposer: caller,
      description,
      target,
      amount,
      startBlock: currentBlock,
      endBlock: currentBlock + this.VOTING_PERIOD,
      forVotes: 0,
      againstVotes: 0,
      executed: false,
      passed: false,
    });
    this.state.proposalCounter = proposalId;
    return { ok: true, value: proposalId };
  }

  voteOnProposal(caller: string, proposalId: number, amount: number, forVote: boolean): ClarityResponse<boolean> {
    const proposal = this.state.proposals.get(proposalId);
    if (!proposal) return { ok: false, value: this.ERR_NO_PROPOSAL };
    const balance = this.state.balances.get(caller) ?? 0;
    const voteKey = `${proposalId}-${caller}`;
    if (this.state.blockHeight > proposal.endBlock) return { ok: false, value: this.ERR_VOTING_ENDED };
    if (balance < amount) return { ok: false, value: this.ERR_INSUFFICIENT_BALANCE };
    if (amount <= 0) return { ok: false, value: this.ERR_INVALID_AMOUNT };
    if (this.state.votes.has(voteKey)) return { ok: false, value: this.ERR_ALREADY_VOTED };
    const voteWeight = amount; // Mock quadratic vote
    this.state.balances.set(caller, balance - amount);
    this.state.votes.set(voteKey, { voteAmount: voteWeight, direction: forVote });
    if (forVote) proposal.forVotes += voteWeight;
    else proposal.againstVotes += voteWeight;
    this.state.proposals.set(proposalId, proposal);
    return { ok: true, value: true };
  }

  endVoting(caller: string, proposalId: number): ClarityResponse<boolean> {
    const proposal = this.state.proposals.get(proposalId);
    if (!proposal) return { ok: false, value: this.ERR_NO_PROPOSAL };
    if (this.state.blockHeight <= proposal.endBlock) return { ok: false, value: this.ERR_VOTING_ACTIVE };
    if (proposal.executed) return { ok: false, value: this.ERR_NO_PROPOSAL };
    const totalVotes = proposal.forVotes + proposal.againstVotes;
    const quorumRequired = (this.state.totalSupply * this.QUORUM_PERCENT) / 100;
    const passed = totalVotes >= quorumRequired && proposal.forVotes > proposal.againstVotes;
    proposal.passed = passed;
    this.state.proposals.set(proposalId, proposal);
    return { ok: true, value: passed };
  }

  executeProposal(caller: string, proposalId: number): ClarityResponse<boolean> {
    const proposal = this.state.proposals.get(proposalId);
    if (!proposal) return { ok: false, value: this.ERR_NO_PROPOSAL };
    if (!proposal.passed) return { ok: false, value: this.ERR_NO_PROPOSAL };
    if (proposal.executed) return { ok: false, value: this.ERR_NO_PROPOSAL };
    if (this.state.blockHeight < proposal.endBlock + this.TIMELOCK_PERIOD)
      return { ok: false, value: this.ERR_TIMELOCK_NOT_MET };
    proposal.executed = true;
    this.state.proposals.set(proposalId, proposal);
    return { ok: true, value: true };
  }

  getBalance(account: string): ClarityResponse<number> {
    return { ok: true, value: this.state.balances.get(account) ?? 0 };
  }

  getProposal(proposalId: number): ClarityResponse<Proposal | null> {
    return { ok: true, value: this.state.proposals.get(proposalId) ?? null };
  }

  getVote(proposalId: number, voter: string): ClarityResponse<Vote | null> {
    return { ok: true, value: this.state.votes.get(`${proposalId}-${voter}`) ?? null };
  }

  getTotalSupply(): ClarityResponse<number> {
    return { ok: true, value: this.state.totalSupply };
  }

  getProposalCount(): ClarityResponse<number> {
    return { ok: true, value: this.state.proposalCounter };
  }
}

const accounts = {
  deployer: "deployer",
  user1: "wallet_1",
  user2: "wallet_2",
  user3: "wallet_3",
  zero: "SP000000000000000000002Q6VF78",
};

describe("GovernanceDAO Contract", () => {
  let contract: GovernanceDAOMock;

  beforeEach(() => {
    contract = new GovernanceDAOMock();
    vi.resetAllMocks();
  });

  it("should initialize correctly", () => {
    expect(contract.getTotalSupply()).toEqual({ ok: true, value: 0 });
    expect(contract.getProposalCount()).toEqual({ ok: true, value: 0 });
  });

  it("should allow admin to mint tokens", () => {
    const mint = contract.mintTokens(accounts.deployer, accounts.user1, 5000);
    expect(mint).toEqual({ ok: true, value: true });
    expect(contract.getBalance(accounts.user1)).toEqual({ ok: true, value: 5000 });
    expect(contract.getTotalSupply()).toEqual({ ok: true, value: 5000 });
  });

  it("should prevent non-admin from minting", () => {
    const mint = contract.mintTokens(accounts.user1, accounts.user2, 1000);
    expect(mint).toEqual({ ok: false, value: 100 });
  });

  it("should prevent minting to zero principal", () => {
    const mint = contract.mintTokens(accounts.deployer, accounts.zero, 1000);
    expect(mint).toEqual({ ok: false, value: 110 });
  });

  it("should allow creating a proposal", () => {
    contract.mintTokens(accounts.deployer, accounts.user1, 5000);
    const create = contract.createProposal(accounts.user1, "Rebuild School", accounts.user2, 1000000);
    expect(create).toEqual({ ok: true, value: 1 });
    expect(contract.getProposalCount()).toEqual({ ok: true, value: 1 });
    expect(contract.getProposal(1)).toEqual({
      ok: true,
      value: expect.objectContaining({ description: "Rebuild School", amount: 1000000, passed: false }),
    });
  });

  it("should prevent proposal with insufficient tokens", () => {
    contract.mintTokens(accounts.deployer, accounts.user1, 500);
    const create = contract.createProposal(accounts.user1, "Test", accounts.user2, 1000);
    expect(create).toEqual({ ok: false, value: 105 });
  });

  it("should prevent proposal with invalid target", () => {
    contract.mintTokens(accounts.deployer, accounts.user1, 5000);
    const create = contract.createProposal(accounts.user1, "Test", accounts.zero, 1000);
    expect(create).toEqual({ ok: false, value: 110 });
  });

  it("should prevent proposal with long description", () => {
    contract.mintTokens(accounts.deployer, accounts.user1, 5000);
    const create = contract.createProposal(accounts.user1, "a".repeat(501), accounts.user2, 1000);
    expect(create).toEqual({ ok: false, value: 110 });
  });

  it("should allow voting on active proposal", () => {
    contract.mintTokens(accounts.deployer, accounts.user1, 5000);
    contract.mintTokens(accounts.deployer, accounts.user2, 3000);
    contract.createProposal(accounts.user1, "Test", accounts.user3, 100000);
    const vote1 = contract.voteOnProposal(accounts.user1, 1, 2000, true);
    expect(vote1).toEqual({ ok: true, value: true });
    const vote2 = contract.voteOnProposal(accounts.user2, 1, 1500, false);
    expect(vote2).toEqual({ ok: true, value: true });
    expect(contract.getProposal(1)).toEqual({
      ok: true,
      value: expect.objectContaining({ forVotes: 2000, againstVotes: 1500 }),
    });
  });

  it("should prevent double voting", () => {
    contract.mintTokens(accounts.deployer, accounts.user1, 5000);
    contract.createProposal(accounts.user1, "Test", accounts.user2, 1000);
    contract.voteOnProposal(accounts.user1, 1, 1000, true);
    const secondVote = contract.voteOnProposal(accounts.user1, 1, 500, true);
    expect(secondVote).toEqual({ ok: false, value: 106 });
  });

  it("should end voting and pass with quorum", () => {
    contract.mintTokens(accounts.deployer, accounts.user1, 10000);
    contract.mintTokens(accounts.deployer, accounts.user2, 10000);
    contract.createProposal(accounts.user1, "Test", accounts.user2, 1000);
    contract.voteOnProposal(accounts.user1, 1, 4000, true);
    contract.voteOnProposal(accounts.user2, 1, 3000, true);
    contract.setBlockHeight(1000 + 1440 + 1);
    const end = contract.endVoting(accounts.user1, 1);
    expect(end).toEqual({ ok: true, value: true });
  });

  it("should fail quorum check", () => {
    contract.mintTokens(accounts.deployer, accounts.user1, 10000);
    contract.mintTokens(accounts.deployer, accounts.user2, 10000);
    contract.createProposal(accounts.user1, "Test", accounts.user2, 1000);
    contract.voteOnProposal(accounts.user1, 1, 3000, true);
    contract.setBlockHeight(1000 + 1440 + 1);
    const end = contract.endVoting(accounts.user1, 1);
    expect(end).toEqual({ ok: true, value: false });
  });

  it("should execute proposal after timelock", () => {
    contract.mintTokens(accounts.deployer, accounts.user1, 10000);
    contract.createProposal(accounts.user1, "Test", accounts.user2, 1000);
    contract.voteOnProposal(accounts.user1, 1, 5000, true);
    contract.setBlockHeight(1000 + 1440 + 1);
    contract.endVoting(accounts.user1, 1);
    contract.setBlockHeight(1000 + 1440 + 720 + 1);
    const execute = contract.executeProposal(accounts.user1, 1);
    expect(execute).toEqual({ ok: true, value: true });
    expect(contract.getProposal(1)).toEqual({
      ok: true,
      value: expect.objectContaining({ executed: true }),
    });
  });

  it("should prevent execution before timelock", () => {
    contract.mintTokens(accounts.deployer, accounts.user1, 10000);
    contract.createProposal(accounts.user1, "Test", accounts.user2, 1000);
    contract.voteOnProposal(accounts.user1, 1, 5000, true);
    contract.setBlockHeight(1000 + 1440 + 1);
    contract.endVoting(accounts.user1, 1);
    contract.setBlockHeight(1000 + 1440 + 719);
    const execute = contract.executeProposal(accounts.user1, 1);
    expect(execute).toEqual({ ok: false, value: 109 });
  });
});