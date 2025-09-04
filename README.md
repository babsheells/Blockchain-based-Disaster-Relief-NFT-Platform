# 🌍 Blockchain-based Disaster Relief NFT Platform

Welcome to a transparent way to support disaster-affected communities through art! This project enables artists from impacted areas to mint and auction NFTs of their work on the Stacks blockchain. Proceeds are channeled directly to rebuilding efforts with full on-chain traceability, solving real-world issues like lack of transparency in charitable donations, potential corruption, and inefficient fund distribution during crises.

## ✨ Features

🎨 Mint NFTs representing art from disaster-affected artists  
💰 Auction NFTs with automated bidding and settlement  
🔒 Verify artist and community eligibility to prevent fraud  
📊 Traceable fund flows from auctions to rebuilding projects  
🏗️ Automated distribution of proceeds to verified recipients  
🗳️ Community governance for approving rebuilding initiatives  
📈 Real-time donation tracking and reporting  
🚫 Anti-fraud measures like unique artist registration and bid validation  

## 🛠 How It Works

**For Artists**  
- Register as an artist from an affected community by providing proof (e.g., a hash of verification documents).  
- Mint an NFT of your artwork, including metadata like title, description, and community impact story.  
- List the NFT for auction, setting parameters like starting bid and duration.  

**For Buyers/Donors**  
- Browse and bid on NFTs using STX (Stacks' native token).  
- Winning bids automatically transfer funds to an escrow, with the NFT delivered to the winner.  
- Track how your contribution is used in real-time via on-chain logs.  

**For Communities/Rebuilders**  
- Propose and vote on rebuilding projects through governance.  
- Receive funds directly once milestones are verified on-chain.  
- Generate reports showing full fund traceability from auction to impact.  

That's it! Empower artists, ensure transparent aid, and rebuild communities with blockchain accountability.

## 📜 Smart Contracts

This project involves 8 smart contracts written in Clarity for the Stacks blockchain, ensuring modularity, security, and interoperability:

1. **ArtistRegistry.clar**: Handles registration and verification of artists from affected communities. Stores hashed proofs and prevents duplicates.  
2. **NFTMinter.clar**: SIP-009 compliant contract for minting NFTs. Includes metadata storage for art details and community ties.  
3. **AuctionHouse.clar**: Manages NFT auctions with bidding logic, time-bound sessions, and automatic winner selection.  
4. **EscrowVault.clar**: Securely holds auction proceeds in escrow until distribution conditions are met.  
5. **FundDistributor.clar**: Automates payout of funds to verified rebuilding projects based on governance approvals.  
6. **GovernanceDAO.clar**: Enables community voting on fund usage proposals using a simple token-based system.  
7. **TraceabilityLogger.clar**: Logs all transactions and milestones for immutable auditing and reporting.  
8. **VerificationOracle.clar**: Integrates off-chain verifiers (e.g., via traits) to confirm artist eligibility and project milestones without centralization.  

These contracts interact seamlessly: e.g., an auction in AuctionHouse triggers escrow in EscrowVault, which releases funds via FundDistributor after GovernanceDAO approval, all logged in TraceabilityLogger.